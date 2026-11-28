import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/form";
import { Badge, Card, Empty, Field, fmtDateTime, Input, PageHeader, Textarea } from "@/components/ui";
import { MODALITY_LABEL, money, type Modality } from "@/lib/directory";
import { createClient, requireRole } from "@/lib/supabase/server";
import { isoToLocal } from "@/lib/time";
import { acceptRequest, respondRequest } from "./actions";

export const metadata = { title: "Solicitudes" };

type Req = {
  id: string; modality: Modality; address: string | null; area: string | null; preferred_start: string | null; quote: { lines?: { label: string; amount: number }[] };
  quote_total: number; patient_name: string; phone: string | null; age: number | null; goal: string | null; message: string | null; status: string;
  final_price: number | null; final_start: string | null; reply: string | null; patient_id: string | null; created_at: string;
};
const TONE = { enviada: "warn", contrapropuesta: "info", aceptada: "primary", rechazada: "neutral", cancelada: "neutral" } as const;

export default async function Solicitudes() {
  await requireRole("nutriologo");
  const supabase = await createClient();
  const { data } = await supabase.from("consult_requests").select("*").order("created_at", { ascending: false }).limit(100);
  const rows = (data ?? []) as Req[];
  const open = rows.filter((r) => r.status === "enviada" || r.status === "contrapropuesta"), closed = rows.filter((r) => !open.includes(r));

  return (
    <>
      <PageHeader title="Solicitudes" subtitle="Personas que te encontraron en el directorio y te piden su primera consulta. Al aceptar, se vuelven tus pacientes con su cita agendada." />
      {!rows.length && <Empty>Aún no recibes solicitudes. <Link href="/consultorio/perfil-publico" className="font-semibold text-primary hover:underline">Publica tu perfil</Link> para aparecer en el directorio.</Empty>}
      <div className="grid gap-4">
        {open.map((r) => (
          <Card key={r.id} title={<span className="flex flex-wrap items-center gap-2">{r.patient_name}<Badge tone={TONE[r.status as keyof typeof TONE]}>{r.status}</Badge><span className="text-sm font-normal text-muted">{fmtDateTime(r.created_at)}</span></span>}>
            <dl className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <D k="Modalidad" v={`${MODALITY_LABEL[r.modality]}${r.area ? ` · ${r.area}` : ""}`} />
              <D k="Horario que prefiere" v={r.preferred_start ? fmtDateTime(r.preferred_start) : "Sin preferencia"} />
              <D k="Edad · teléfono" v={`${r.age ?? "—"} · ${r.phone ?? "—"}`} />
              <D k="Cotización" v={`${money(Number(r.quote_total))}${r.quote?.lines?.length ? ` (${r.quote.lines.map((l) => l.label).join(" + ")})` : ""}`} />
            </dl>
            {r.address && <p className="mt-2 text-sm"><span className="text-muted">Dirección para domicilio:</span> {r.address}</p>}
            {(r.goal || r.message) && <p className="mt-2 whitespace-pre-line text-sm"><span className="text-muted">Objetivo y mensaje:</span> {[r.goal, r.message].filter(Boolean).join(" — ")}</p>}
            {r.status === "contrapropuesta" && <p className="mt-2 text-sm text-muted">Tu contrapropuesta: {r.final_price != null ? money(Number(r.final_price)) : ""}{r.final_start ? ` · ${fmtDateTime(r.final_start)}` : ""}{r.reply ? ` · «${r.reply}»` : ""}</p>}
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <ActionForm action={acceptRequest.bind(null, r.id)} className="grid gap-2 rounded-2xl border border-primary/40 p-3">
                <p className="text-sm font-semibold">Aceptar y agendar</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <Field label="Precio final"><Input name="price" inputMode="decimal" defaultValue={r.final_price ?? r.quote_total} /></Field>
                  <Field label="Fecha y hora"><Input name="start" type="datetime-local" defaultValue={r.final_start ? isoToLocal(r.final_start) : r.preferred_start ? isoToLocal(r.preferred_start) : ""} /></Field>
                  <Field label="Minutos"><Input name="minutes" inputMode="numeric" defaultValue="60" /></Field>
                </div>
                <Textarea name="reply" rows={2} placeholder="Mensaje de bienvenida (opcional)" aria-label="Mensaje" />
                <div><SubmitButton size="sm">Aceptar como paciente</SubmitButton></div>
              </ActionForm>
              <div className="grid gap-3">
                <ActionForm action={respondRequest.bind(null, r.id, "contrapropuesta")} className="grid gap-2 rounded-2xl border border-border p-3">
                  <p className="text-sm font-semibold">Proponer otro precio u horario</p>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Precio"><Input name="price" inputMode="decimal" /></Field>
                    <Field label="Fecha y hora"><Input name="start" type="datetime-local" /></Field>
                  </div>
                  <Input name="reply" placeholder="Mensaje" aria-label="Mensaje de contrapropuesta" />
                  <div><SubmitButton size="sm" variant="secondary">Enviar propuesta</SubmitButton></div>
                </ActionForm>
                <ActionForm action={respondRequest.bind(null, r.id, "rechazada")} className="flex flex-wrap items-end gap-2">
                  <Input name="reply" placeholder="Motivo amable (p. ej. no tengo horario esa semana)" aria-label="Motivo del rechazo" className="min-w-0 flex-1" />
                  <SubmitButton size="sm" variant="ghost">Rechazar</SubmitButton>
                </ActionForm>
              </div>
            </div>
          </Card>
        ))}
        {closed.length > 0 && (
          <Card title="Historial">
            <ul className="grid gap-1.5 text-sm">
              {closed.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-2">
                  <Badge tone={TONE[r.status as keyof typeof TONE]}>{r.status}</Badge>{r.patient_name}<span className="text-muted">· {fmtDateTime(r.created_at)}</span>
                  {r.patient_id && <Link href={`/consultorio/pacientes/${r.patient_id}`} className="font-semibold text-primary hover:underline">Ver expediente</Link>}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </>
  );
}

function D({ k, v }: { k: string; v: string }) {
  return <div className="rounded-xl bg-surface-2 p-2.5"><dt className="text-xs text-muted">{k}</dt><dd className="font-semibold">{v}</dd></div>;
}
