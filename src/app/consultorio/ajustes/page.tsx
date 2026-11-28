import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionForm, SubmitButton, type FormState } from "@/components/form";
import { Alert, Card, Field, fmtDateTime, Input, PageHeader, Select, Stat, Table, Td } from "@/components/ui";
import { createClient, requireRole } from "@/lib/supabase/server";
import { getSubscription } from "@/lib/plan";
import { MfaSettings } from "@/components/mfa-settings";
import { AiMeter } from "@/components/ai-meter";
import { budgetForQueries, messagesForTokens, nearestLength, queriesFor, RESPONSE_LENGTH, tokensForMessages } from "@/lib/ai/meter";
import { isSpecialty, SPECIALTY_HINT, SPECIALTY_KEYS, SPECIALTY_LABEL } from "@/lib/specialties";

export const metadata = { title: "Ajustes" };

async function saveClinic(_: FormState, fd: FormData): Promise<FormState> {
  "use server";
  const s = await requireRole("nutriologo");
  const t = (k: string) => String(fd.get(k) ?? "").trim().slice(0, 300) || null;
  const supabase = await createClient();
  let logo_path: string | undefined;
  const logo = fd.get("logo");
  if (logo instanceof File && logo.size > 0) {
    if (!["image/png", "image/jpeg"].includes(logo.type) || logo.size > 2e6) return { error: "Logo PNG o JPG de máximo 2 MB." };
    logo_path = `${s.clinicId}/logo.${logo.type === "image/png" ? "png" : "jpg"}`;
    const up = await supabase.storage.from("clinic").upload(logo_path, logo, { contentType: logo.type, upsert: true });
    if (up.error) return { error: up.error.message };
  }
  const { error } = await supabase.from("clinic_settings").update({
    name: t("name") ?? "Consultorio de Nutrición", nutritionist_name: t("nutritionist_name"), license: t("license"),
    address: t("address"), phone: t("phone"), email: t("email"), ...(logo_path ? { logo_path } : {}), updated_at: new Date().toISOString(),
  }).eq("clinic_id", s.clinicId!);
  if (error) return { error: error.message };
  revalidatePath("/consultorio/ajustes");
  return { ok: "Datos del consultorio guardados." };
}

async function saveSpecialties(_: FormState, fd: FormData): Promise<FormState> {
  "use server";
  const s = await requireRole("nutriologo");
  const list = fd.getAll("specialties").map(String).filter(isSpecialty);
  if (!list.length) return { error: "Elige al menos una especialidad." };
  const supabase = await createClient();
  const { error } = await supabase.from("clinic_settings").update({ specialties: list, updated_at: new Date().toISOString() }).eq("clinic_id", s.clinicId!);
  if (error) return { error: error.message };
  revalidatePath("/consultorio", "layout");
  return { ok: "Especialidades guardadas: las medidas y fórmulas ya se adaptan." };
}

const FIELD_LABEL: Record<string, string> = {
  monthly_queries: "consultas al mes", pro_reserve_pct: "reserva para ti", patient_daily_messages: "mensajes al día por paciente",
  patient_monthly_messages: "mensajes al mes por paciente", per_minute_limit: "mensajes por minuto", max_input_chars: "largo máximo del mensaje",
  max_output_tokens: "largo de respuesta de Vita", pro_max_output_tokens: "largo de tus respuestas", history_turns: "memoria de la conversación",
};

async function saveAi(_: FormState, fd: FormData): Promise<FormState> {
  "use server";
  const s = await requireRole("nutriologo");
  const d = z.object({
    monthly_queries: z.coerce.number().int().min(0).max(100000),
    pro_reserve_pct: z.coerce.number().min(0).max(100),
    patient_daily_messages: z.coerce.number().int().min(0).max(1000),
    patient_monthly_messages: z.coerce.number().int().min(0).max(100000),
    per_minute_limit: z.coerce.number().int().min(1).max(60),
    max_input_chars: z.coerce.number().int().min(100).max(20000),
    max_output_tokens: z.coerce.number().int().min(100).max(8000),
    pro_max_output_tokens: z.coerce.number().int().min(100).max(16000),
    history_turns: z.coerce.number().int().min(0).max(30),
  }).safeParse(Object.fromEntries(fd));
  if (!d.success) return { error: "Revisa el valor de: " + (FIELD_LABEL[String(d.error.issues[0].path[0])] ?? d.error.issues[0].path.join(".")) };
  const supabase = await createClient();
  const { monthly_queries, patient_monthly_messages, ...rest } = d.data;
  const { error } = await supabase.from("ai_settings").update({
    ...rest, monthly_budget_usd: budgetForQueries(monthly_queries), patient_monthly_tokens: tokensForMessages(patient_monthly_messages),
    enabled: fd.get("enabled") === "on", updated_at: new Date().toISOString(),
  }).eq("clinic_id", s.clinicId!);
  if (error) return { error: error.message };
  revalidatePath("/consultorio/ajustes");
  return { ok: "Límites de IA guardados." };
}

export default async function Settings() {
  await requireRole("nutriologo");
  const supabase = await createClient();
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  const [clinic, ai, usage, recent, profiles] = await Promise.all([
    supabase.from("clinic_settings").select("*").single(),
    supabase.from("ai_settings").select("*").single(),
    supabase.from("ai_usage").select("user_id, role, input_tokens, output_tokens, cost_usd, status, created_at").gte("created_at", monthStart),
    supabase.from("ai_messages").select("user_id, role, content, blocked_reason, created_at").order("created_at", { ascending: false }).limit(40),
    supabase.from("patients").select("user_id, full_name").not("user_id", "is", null),
  ]);
  const c = clinic.data!, a = ai.data!;
  const sub = await getSubscription();
  const planCap = sub?.plan.ai_budget_usd ?? Infinity;
  const budget = Math.min(Number(a.monthly_budget_usd), planCap);
  const names = Object.fromEntries((profiles.data ?? []).map((p) => [p.user_id, p.full_name]));
  const rows = usage.data ?? [];
  const spent = rows.reduce((x, r) => x + Number(r.cost_usd), 0);
  const byUser = new Map<string, { calls: number; tokens: number; cost: number; role: string }>();
  for (const r of rows) {
    const u = byUser.get(r.user_id) ?? { calls: 0, tokens: 0, cost: 0, role: r.role };
    u.calls++; u.tokens += r.input_tokens + r.output_tokens; u.cost += Number(r.cost_usd);
    byUser.set(r.user_id, u);
  }
  const pct = budget ? Math.round((spent / budget) * 100) : 0;

  return (
    <>
      <PageHeader title="Ajustes del consultorio e IA" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Especialidad" className="lg:col-span-2">
          <div id="especialidad" className="-mt-16 pt-16" />
          <p className="mb-3 text-sm text-muted">Las medidas, fórmulas y secciones del expediente se adaptan a lo que eliges. Puedes elegir varias y, en cada paciente, activar otro perfil (por ejemplo, un deportista en consulta general).</p>
          <ActionForm action={saveSpecialties} className="grid gap-3">
            <div className="grid gap-2 sm:grid-cols-2">
              {SPECIALTY_KEYS.map((k) => (
                <label key={k} className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3 has-[:checked]:border-primary has-[:checked]:bg-primary-soft">
                  <input type="checkbox" name="specialties" value={k} defaultChecked={!!c.specialties?.includes(k)} className="mt-1" />
                  <span><span className="block font-semibold">{SPECIALTY_LABEL[k]}</span><span className="text-sm text-muted">{SPECIALTY_HINT[k]}</span></span>
                </label>
              ))}
            </div>
            <div><SubmitButton size="sm">Guardar especialidades</SubmitButton></div>
          </ActionForm>
        </Card>
        <MfaSettings />
        <Card title="Datos del consultorio (aparecen en los PDF y en tu aviso de privacidad)">
          <ActionForm action={saveClinic} className="grid gap-3 sm:grid-cols-2">
            <Field label="Nombre del consultorio"><Input name="name" defaultValue={c.name} /></Field>
            <Field label="Nutriólogo(a)"><Input name="nutritionist_name" defaultValue={c.nutritionist_name ?? ""} /></Field>
            <Field label="Cédula profesional"><Input name="license" defaultValue={c.license ?? ""} /></Field>
            <Field label="Teléfono"><Input name="phone" defaultValue={c.phone ?? ""} /></Field>
            <Field label="Correo (recibe alertas)"><Input name="email" type="email" defaultValue={c.email ?? ""} /></Field>
            <Field label="Dirección"><Input name="address" defaultValue={c.address ?? ""} /></Field>
            <Field label="Logo (PNG/JPG)" hint={c.logo_path ? "Ya hay un logo cargado" : undefined}><Input type="file" name="logo" accept="image/png,image/jpeg" className="py-2" /></Field>
            <div className="flex items-end"><SubmitButton size="sm">Guardar</SubmitButton></div>
          </ActionForm>
        </Card>

        <Card title="Límites del asistente IA (Grok)">
          <ActionForm action={saveAi} className="grid grid-cols-2 gap-3">
            <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" name="enabled" defaultChecked={a.enabled} /> Asistente activado (interruptor de emergencia)</label>
            <Field label="Consultas al mes (aprox.)" hint={Number.isFinite(planCap) ? `Tu plan ${sub!.plan.name} incluye ≈ ${queriesFor(planCap)}; un número mayor no aplica.` : undefined}><Input name="monthly_queries" defaultValue={queriesFor(Number(a.monthly_budget_usd))} inputMode="numeric" /></Field>
            <Field label="Reserva solo para ti (%)" hint="Al llegar a este punto Vita se pausa para tus pacientes y tú sigues"><Input name="pro_reserve_pct" defaultValue={a.pro_reserve_pct} inputMode="numeric" /></Field>
            <Field label="Mensajes a Vita al día por paciente"><Input name="patient_daily_messages" defaultValue={a.patient_daily_messages} inputMode="numeric" /></Field>
            <Field label="Mensajes a Vita al mes por paciente (aprox.)"><Input name="patient_monthly_messages" defaultValue={messagesForTokens(a.patient_monthly_tokens)} inputMode="numeric" /></Field>
            <Field label="Largo de las respuestas de Vita">
              <Select name="max_output_tokens" defaultValue={nearestLength("paciente", a.max_output_tokens)}>{RESPONSE_LENGTH.paciente.map((o) => <option key={o.tokens} value={o.tokens}>{o.label}</option>)}</Select>
            </Field>
            <Field label="Largo de tus respuestas">
              <Select name="pro_max_output_tokens" defaultValue={nearestLength("nutriologo", a.pro_max_output_tokens)}>{RESPONSE_LENGTH.nutriologo.map((o) => <option key={o.tokens} value={o.tokens}>{o.label}</option>)}</Select>
            </Field>
            <details className="col-span-2 rounded-xl border border-border p-3">
              <summary className="cursor-pointer text-sm font-semibold">Avanzado</summary>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <Field label="Mensajes por minuto (todos)" hint="Freno contra uso abusivo"><Input name="per_minute_limit" defaultValue={a.per_minute_limit} inputMode="numeric" /></Field>
                <Field label="Largo máximo de un mensaje (caracteres)"><Input name="max_input_chars" defaultValue={a.max_input_chars} inputMode="numeric" /></Field>
                <Field label="Memoria de la conversación (mensajes previos)"><Input name="history_turns" defaultValue={a.history_turns} inputMode="numeric" /></Field>
              </div>
            </details>
            <div className="col-span-2"><SubmitButton size="sm">Guardar límites</SubmitButton></div>
          </ActionForm>
          <p className="mt-3 text-xs text-muted">Una consulta es una pregunta tuya al asistente; un mensaje de paciente a Vita gasta unas 3 veces menos. Las cifras son aproximadas y se ajustan con tu uso real.</p>
        </Card>
      </div>

      <h2 id="uso-ia" className="mb-3 mt-6 scroll-mt-20 font-semibold">Uso del asistente este mes</h2>
      <AiMeter />
      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Tus consultas" value={rows.filter((r) => r.role === "nutriologo").length} />
        <Stat label="Mensajes de pacientes a Vita" value={rows.filter((r) => r.role === "paciente").length} />
        <Stat label="Con error" value={rows.filter((r) => r.status === "error").length} hint="No cuentan como uso" />
      </div>
      {pct >= 80 && <div className="mt-3"><Alert tone={pct >= 100 ? "danger" : "warn"}>{pct >= 100 ? "Se agotaron las consultas del mes: el asistente está en pausa hasta el día 1." : "Ya usaste más del 80 % del asistente de este mes."}</Alert></div>}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Por usuario">
          <Table head={["Usuario", "Consultas o mensajes", "Parte del uso"]}>
            {[...byUser].sort((x, y) => y[1].cost - x[1].cost).map(([uid, u]) => (
              <tr key={uid}><Td>{names[uid] ?? (u.role === "nutriologo" ? "Nutriólogo" : "Paciente")}</Td><Td>{u.calls}</Td><Td>{spent ? Math.round((u.cost / spent) * 100) : 0} %</Td></tr>
            ))}
          </Table>
        </Card>
        <Card title="Conversaciones recientes (auditoría)">
          <ul className="max-h-96 divide-y divide-border overflow-y-auto text-sm">
            {recent.data?.map((m, i) => (
              <li key={i} className="py-1.5">
                <p className="text-xs text-muted">{fmtDateTime(m.created_at)} · {names[m.user_id] ?? "Nutriólogo"} · {m.role}{m.blocked_reason ? ` · bloqueado: ${m.blocked_reason}` : ""}</p>
                <p className="line-clamp-2">{m.content}</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
