import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionForm, ConfirmButton, SubmitButton, type FormState } from "@/components/form";
import { Badge, Button, Card, Field, fmtDate, Input, LinkButton, PageHeader, Select } from "@/components/ui";
import { createClient, requireRole } from "@/lib/supabase/server";
import { notifyPatient } from "@/lib/notify-patient";
import { CLINIC_OFFSET, CLINIC_TZ, isoToLocal, localToISO } from "@/lib/time";
import { freeSlots, type Availability } from "@/lib/slots";

export const metadata = { title: "Agenda" };
const DAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const tone = { solicitada: "warn", confirmada: "primary", cancelada: "neutral", completada: "info" } as const;

async function setStatus(id: string, status: string) {
  "use server";
  await requireRole("nutriologo");
  const supabase = await createClient();
  const { data } = await supabase.from("appointments").update({ status }).eq("id", id).select("patient_id, starts_at").maybeSingle();
  if (data && (status === "confirmada" || status === "cancelada")) {
    const when = new Intl.DateTimeFormat("es-MX", { timeZone: CLINIC_TZ, weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }).format(new Date(data.starts_at));
    notifyPatient(data.patient_id, status === "confirmada"
      ? { title: "Cita confirmada", body: `Te esperamos el ${when}.`, url: "/portal/citas", tag: `cita-${id}` }
      : { title: "Cita cancelada", body: `Se canceló tu cita del ${when}. Puedes agendar otra.`, url: "/portal/citas", tag: `cita-${id}` });
  }
  revalidatePath("/consultorio/agenda");
}

async function createAppointment(_: FormState, fd: FormData): Promise<FormState> {
  "use server";
  await requireRole("nutriologo");
  const raw = Object.fromEntries(fd);
  // Horario libre sugerido ("inicio|fin") o fecha y duración manuales
  const slot = typeof raw.slot === "string" && raw.slot.includes("|") ? raw.slot.split("|") : null;
  const d = z.object({ patient_id: z.uuid(), starts_at: z.string().min(16), minutes: z.coerce.number().int().min(15).max(240), reason: z.string().max(300).optional() })
    .safeParse(slot ? { ...raw, starts_at: slot[0], minutes: Math.round((new Date(slot[1]).getTime() - new Date(slot[0]).getTime()) / 60e3) } : raw);
  if (!d.success) return { error: "Elige paciente y un horario (sugerido o con fecha y duración)." };
  const start = slot ? new Date(slot[0]).toISOString() : localToISO(d.data.starts_at);
  const supabase = await createClient();
  const { error } = await supabase.from("appointments").insert({
    patient_id: d.data.patient_id, starts_at: start, ends_at: new Date(new Date(start).getTime() + d.data.minutes * 60e3).toISOString(),
    status: "confirmada", reason: d.data.reason || null,
  });
  if (error) return { error: error.code === "23P01" ? "Ese horario se empalma con otra cita." : error.message };
  const when = new Intl.DateTimeFormat("es-MX", { timeZone: CLINIC_TZ, weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }).format(new Date(start));
  notifyPatient(d.data.patient_id, { title: "Tienes una cita nueva", body: `Te esperamos el ${when}.`, url: "/portal/citas", tag: "cita-nueva" });
  revalidatePath("/consultorio/agenda");
  return { ok: "Cita agendada." };
}

async function addAvailability(_: FormState, fd: FormData): Promise<FormState> {
  "use server";
  await requireRole("nutriologo");
  const d = z.object({ weekday: z.coerce.number().int().min(0).max(6), start_time: z.string(), end_time: z.string(), slot_minutes: z.coerce.number().int().min(15).max(240) })
    .safeParse(Object.fromEntries(fd));
  if (!d.success || d.data.start_time >= d.data.end_time) return { error: "Horario inválido." };
  const supabase = await createClient();
  const { error } = await supabase.from("availability").insert(d.data);
  if (error) return { error: error.message };
  revalidatePath("/consultorio/agenda");
  return { ok: "Horario agregado." };
}

async function removeAvailability(id: string) {
  "use server";
  await requireRole("nutriologo");
  const supabase = await createClient();
  await supabase.from("availability").delete().eq("id", id);
  revalidatePath("/consultorio/agenda");
}

const STATUS_LABEL = { solicitada: "Por confirmar", confirmada: "Confirmada", cancelada: "Cancelada", completada: "Completada" } as const;
const ymd = (t: Date) => isoToLocal(t).slice(0, 10);
/** Lunes de la semana (fecha local del consultorio) */
function mondayOf(day: string) {
  const d = new Date(`${day}T12:00:00${CLINIC_OFFSET}`);
  return new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 864e5);
}

export default async function Agenda({ searchParams }: { searchParams: Promise<{ semana?: string }> }) {
  const { semana } = await searchParams;
  const today = ymd(new Date());
  const monday = mondayOf(/^\d{4}-\d{2}-\d{2}$/.test(semana ?? "") ? semana! : today);
  const weekStart = new Date(`${ymd(monday)}T00:00:00${CLINIC_OFFSET}`);
  const weekEnd = new Date(weekStart.getTime() + 7 * 864e5);
  const supabase = await createClient();
  const [appts, pending, avail, patients, busy] = await Promise.all([
    supabase.from("appointments").select("*, patients(full_name)").gte("starts_at", weekStart.toISOString()).lt("starts_at", weekEnd.toISOString()).order("starts_at"),
    supabase.from("appointments").select("*, patients(full_name)").eq("status", "solicitada").gte("starts_at", new Date().toISOString()).order("starts_at").limit(20),
    supabase.from("availability").select("*").order("weekday").order("start_time"),
    supabase.from("patients").select("id, full_name").eq("active", true).order("full_name"),
    supabase.rpc("busy_slots", { p_from: new Date().toISOString(), p_to: new Date(Date.now() + 21 * 864e5).toISOString() }),
  ]);
  const free = freeSlots((avail.data ?? []) as Availability[], busy.data ?? [], 21).slice(0, 60);
  const freeByDay = new Map<string, typeof free>();
  for (const sl of free) {
    const k = fmtDate(sl.start, { weekday: "long", day: "numeric", month: "long" });
    freeByDay.set(k, [...(freeByDay.get(k) ?? []), sl]);
  }
  // Duración más usada en el horario de atención: valor por defecto de la cita manual
  const counts = new Map<number, number>();
  for (const a of avail.data ?? []) counts.set(a.slot_minutes, (counts.get(a.slot_minutes) ?? 0) + 1);
  const defaultMinutes = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 60;
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday.getTime() + i * 864e5);
    const key = ymd(d);
    return { key, label: fmtDate(d.toISOString(), { weekday: "long", day: "numeric" }), list: (appts.data ?? []).filter((a) => ymd(new Date(a.starts_at)) === key) };
  });
  const shift = (n: number) => `/consultorio/agenda?semana=${ymd(new Date(monday.getTime() + n * 7 * 864e5))}`;
  type Appt = NonNullable<typeof appts.data>[number];
  const now = new Date();
  const row = (a: Appt, withDay = false) => (
    <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
      <span>
        <strong>{fmtDate(a.starts_at, withDay ? { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" } : { timeStyle: "short" })}</strong> · {(a.patients as { full_name: string } | null)?.full_name}
        {a.reason && <span className="text-muted"> · {a.reason}</span>}
      </span>
      <span className="flex flex-wrap items-center gap-1">
        <Badge tone={tone[a.status as keyof typeof tone]}>{STATUS_LABEL[a.status as keyof typeof STATUS_LABEL] ?? a.status}</Badge>
        {a.status === "solicitada" && <form action={setStatus.bind(null, a.id, "confirmada")}><Button size="sm" variant="secondary">Confirmar</Button></form>}
        {a.status === "confirmada" && new Date(a.starts_at) < now && <form action={setStatus.bind(null, a.id, "completada")}><Button size="sm" variant="ghost">Completada</Button></form>}
        {["solicitada", "confirmada"].includes(a.status) && <form action={setStatus.bind(null, a.id, "cancelada")}><ConfirmButton message="¿Cancelar la cita? Se le avisa al paciente.">Cancelar</ConfirmButton></form>}
      </span>
    </li>
  );

  return (
    <>
      <PageHeader title="Agenda" />
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          {(pending.data?.length ?? 0) > 0 && (
            <Card title={`Por confirmar (${pending.data!.length})`}>
              <ul className="divide-y divide-border text-sm">{pending.data!.map((a) => row(a, true))}</ul>
            </Card>
          )}
          <Card title="Semana">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">{fmtDate(monday.toISOString(), { day: "numeric", month: "long" })} – {fmtDate(new Date(monday.getTime() + 6 * 864e5).toISOString(), { day: "numeric", month: "long", year: "numeric" })}</p>
              <div className="flex gap-1">
                <LinkButton href={shift(-1)} size="sm" variant="ghost" aria-label="Semana anterior">←</LinkButton>
                <LinkButton href="/consultorio/agenda" size="sm" variant="secondary">Hoy</LinkButton>
                <LinkButton href={shift(1)} size="sm" variant="ghost" aria-label="Semana siguiente">→</LinkButton>
              </div>
            </div>
            <div className="grid gap-3">
              {days.map((d) => (
                <div key={d.key} className={d.key === today ? "-mx-2 rounded-xl bg-primary-soft/50 px-2 py-1" : ""}>
                  <h3 className="text-sm font-semibold capitalize">{d.label}{d.key === today && <span className="ml-2 text-xs font-normal normal-case text-primary">hoy</span>}</h3>
                  {d.list.length ? <ul className="divide-y divide-border text-sm">{d.list.map((a) => row(a))}</ul> : <p className="text-xs text-muted">Sin citas</p>}
                </div>
              ))}
            </div>
          </Card>
        </div>
        <div className="flex flex-col gap-4">
          <Card title="Agendar cita">
            <ActionForm action={createAppointment} resetOnOk className="grid gap-2">
              <Field label="Paciente"><Select name="patient_id" required defaultValue=""><option value="" disabled>Selecciona…</option>{patients.data?.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}</Select></Field>
              {free.length > 0 && (
                <Field label="Horario libre" hint="Según tu horario de atención y las citas ocupadas">
                  <Select name="slot" defaultValue="">
                    <option value="">Otro horario (abajo)…</option>
                    {[...freeByDay].map(([day, list]) => (
                      <optgroup key={day} label={day}>
                        {list.map((sl) => <option key={sl.start} value={`${sl.start}|${sl.end}`}>{fmtDate(sl.start, { timeStyle: "short" })}</option>)}
                      </optgroup>
                    ))}
                  </Select>
                </Field>
              )}
              <details className="text-sm" open={free.length === 0}>
                <summary className="cursor-pointer py-1 text-xs font-semibold text-muted">Otro horario</summary>
                <div className="mt-2 grid gap-2">
                  <Field label="Fecha y hora"><Input type="datetime-local" name="starts_at" /></Field>
                  <Field label="Duración (min)"><Input name="minutes" type="number" inputMode="numeric" defaultValue={defaultMinutes} /></Field>
                </div>
              </details>
              <Field label="Motivo"><Input name="reason" /></Field>
              <div><SubmitButton size="sm">Agendar</SubmitButton></div>
            </ActionForm>
          </Card>
          <Card title="Horario de atención">
            <ul className="mb-3 text-sm">
              {avail.data?.map((a) => (
                <li key={a.id} className="flex items-center justify-between py-1">
                  <span>{DAYS[a.weekday]} {a.start_time.slice(0, 5)}–{a.end_time.slice(0, 5)} · {a.slot_minutes} min</span>
                  <form action={removeAvailability.bind(null, a.id)}><ConfirmButton message="¿Quitar horario?">Quitar</ConfirmButton></form>
                </li>
              ))}
            </ul>
            <ActionForm action={addAvailability} className="grid grid-cols-2 gap-2">
              <Field label="Día"><Select name="weekday">{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</Select></Field>
              <Field label="Duración (min)"><Input name="slot_minutes" type="number" defaultValue={60} /></Field>
              <Field label="Desde"><Input name="start_time" type="time" defaultValue="09:00" /></Field>
              <Field label="Hasta"><Input name="end_time" type="time" defaultValue="14:00" /></Field>
              <div><SubmitButton size="sm" variant="secondary">Agregar</SubmitButton></div>
            </ActionForm>
          </Card>
        </div>
      </div>
    </>
  );
}
