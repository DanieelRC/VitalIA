import { ActionForm, ConfirmButton, SubmitButton } from "@/components/form";
import { ProgressChart } from "@/components/progress-chart";
import { SupportForm } from "@/components/support-form";
import { Alert, Badge, Card, Empty, Field, fmtDate, Input, Table, Td, Textarea } from "@/components/ui";
import { ENTERAL_ACCESS, ENTERAL_TYPES, PARENTERAL_ACCESS, TOLERANCE, dayAdherence, type Alert as CalcAlert, type EnteralType } from "@/lib/nutrition/support";
import { createClient } from "@/lib/supabase/server";
import { todayLocal } from "@/lib/time";
import { saveLog, saveOrder, setOrderStatus } from "./actions";

export const metadata = { title: "Soporte nutricional" };

type Computed = {
  enteral: { volume_ml: number; rate_ml_h: number | null; per_feed_ml: number | null; kcal: number; protein_g: number; flush_ml: number; protein_gap_g: number; steps: { hour: number; rate: number }[]; alerts: CalcAlert[] } | null;
  parenteral: { volume_ml: number; rate_ml_h: number; kcal: number; aminoacids_g: number; lipids_g: number; dextrose_g: number; gir: number; osmolarity: number; npc_n_ratio: number; alerts: CalcAlert[] } | null;
};
type Order = {
  id: string; route: string; status: "activa" | "suspendida" | "terminada"; started_on: string; ended_on: string | null; weight_kg: number;
  goals: { kcal: number; protein_g: number; fluid_ml: number }; enteral: { type: EnteralType; access?: keyof typeof ENTERAL_ACCESS; method: string } | null;
  parenteral: { access?: keyof typeof PARENTERAL_ACCESS } | null; computed: Computed; notes: string | null;
};
type Log = { id: string; order_id: string; day: string; delivered_ml: number | null; residual_ml: number | null; glucose: number | null; tolerance: string[]; notes: string | null };

const STATUS_TONE = { activa: "primary", suspendida: "warn", terminada: "neutral" } as const;
const prescribed = (c: Computed) => (c.enteral?.volume_ml ?? 0) + (c.parenteral?.volume_ml ?? 0);

export default async function Soporte({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: orders }, { data: logs }, { data: last }] = await Promise.all([
    supabase.from("nutrition_support_orders").select("*").eq("patient_id", id).order("started_on", { ascending: false }).order("created_at", { ascending: false }),
    supabase.from("nutrition_support_logs").select("*").eq("patient_id", id).order("day"),
    supabase.from("anthropometry").select("weight_kg").eq("patient_id", id).not("weight_kg", "is", null).order("measured_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const list = (orders ?? []) as Order[];
  const all = (logs ?? []) as Log[];
  const current = list.find((o) => o.status === "activa");

  return (
    <div className="grid gap-4">
      {list.map((o) => {
        const ol = all.filter((l) => l.order_id === o.id);
        const vol = prescribed(o.computed);
        const chart = ol.map((l) => ({ date: fmtDate(l.day, { day: "2-digit", month: "short" }), meta: l.delivered_ml != null ? dayAdherence(Number(l.delivered_ml), vol).pct : null }));
        const alerts = [...(o.computed.enteral?.alerts ?? []), ...(o.computed.parenteral?.alerts ?? [])];
        return (
          <Card key={o.id}
            title={<span className="flex flex-wrap items-center gap-2">Soporte {o.route} <Badge tone={STATUS_TONE[o.status]}>{o.status}</Badge><span className="text-sm font-normal text-muted">desde {fmtDate(o.started_on)}{o.ended_on ? ` hasta ${fmtDate(o.ended_on)}` : ""}</span></span>}
            actions={
              <div className="flex flex-wrap gap-2 text-sm">
                <a href={`/api/pdf/soporte/${o.id}`} target="_blank" rel="noreferrer" className="font-semibold text-primary hover:underline">PDF</a>
                {o.status !== "activa" && <form action={async () => { "use server"; await setOrderStatus(id, o.id, "activa"); }}><button className="font-semibold text-primary hover:underline">Reactivar</button></form>}
                {o.status === "activa" && <form action={async () => { "use server"; await setOrderStatus(id, o.id, "suspendida"); }}><button className="font-semibold text-warn hover:underline">Suspender</button></form>}
                {o.status !== "terminada" && <form action={async () => { "use server"; await setOrderStatus(id, o.id, "terminada"); }}><ConfirmButton message="¿Terminar este soporte?">Terminar</ConfirmButton></form>}
              </div>
            }>
            <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              <Item k="Meta" v={`${o.goals.kcal} kcal · ${o.goals.protein_g} g prot · ${o.goals.fluid_ml} mL`} />
              <Item k="Peso de cálculo" v={`${o.weight_kg} kg`} />
              {o.enteral && o.computed.enteral && (
                <>
                  <Item k="Enteral" v={`${ENTERAL_TYPES[o.enteral.type]?.label ?? o.enteral.type}${o.enteral.access ? ` · ${ENTERAL_ACCESS[o.enteral.access]}` : ""}`} />
                  <Item k={o.computed.enteral.rate_ml_h != null ? "Volumen · velocidad" : "Volumen · por toma"} v={`${o.computed.enteral.volume_ml} mL · ${o.computed.enteral.rate_ml_h ?? o.computed.enteral.per_feed_ml} ${o.computed.enteral.rate_ml_h != null ? "mL/h" : "mL"}`} />
                  {o.computed.enteral.steps.length > 1 && <Item k="Progresión (mL/h)" v={o.computed.enteral.steps.map((s) => s.rate).join(" → ")} />}
                  <Item k="Agua extra" v={`${o.computed.enteral.flush_ml} mL/día`} />
                </>
              )}
              {o.computed.parenteral && (
                <>
                  <Item k="Parenteral" v={`${o.computed.parenteral.volume_ml} mL · ${o.computed.parenteral.rate_ml_h} mL/h${o.parenteral?.access ? ` · ${PARENTERAL_ACCESS[o.parenteral.access]}` : ""}`} />
                  <Item k="Dextrosa · AA · lípidos" v={`${o.computed.parenteral.dextrose_g} · ${o.computed.parenteral.aminoacids_g} · ${o.computed.parenteral.lipids_g} g`} />
                  <Item k="VIG · osmolaridad" v={`${o.computed.parenteral.gir} mg/kg/min · ${o.computed.parenteral.osmolarity} mOsm/L`} />
                  <Item k="kcal no proteicas/g N" v={`${o.computed.parenteral.npc_n_ratio}:1`} />
                </>
              )}
            </dl>
            {alerts.length > 0 && <div className="mt-3 grid gap-2">{alerts.map((a, i) => <Alert key={i} tone={a.level === "danger" ? "danger" : a.level === "warn" ? "warn" : "info"}>{a.text}</Alert>)}</div>}
            {o.notes && <p className="mt-3 whitespace-pre-line text-sm">{o.notes}</p>}

            <details className="mt-4 rounded-2xl border border-border p-3" open={o.status === "activa"}>
              <summary className="cursor-pointer text-sm font-semibold">Seguimiento diario ({ol.length})</summary>
              {o.status === "activa" && (
                <ActionForm action={saveLog.bind(null, id, o.id)} resetOnOk className="mt-3 grid gap-3">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <Field label="Día"><Input type="date" name="day" defaultValue={todayLocal()} required /></Field>
                    <Field label={`Administrado (mL de ${vol})`}><Input name="delivered_ml" inputMode="decimal" required /></Field>
                    <Field label="Residuo gástrico (mL)"><Input name="residual_ml" inputMode="decimal" /></Field>
                    <Field label="Glucosa (mg/dL)"><Input name="glucose" inputMode="decimal" /></Field>
                  </div>
                  <fieldset className="flex flex-wrap gap-2">
                    <legend className="mb-1 text-sm">Tolerancia</legend>
                    {TOLERANCE.map((t) => (
                      <label key={t} className="flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-border px-3 text-sm has-[:checked]:border-warn has-[:checked]:bg-warn-soft">
                        <input type="checkbox" name="tolerance" value={t} className="size-3.5" />{t}
                      </label>
                    ))}
                  </fieldset>
                  <Field label="Notas"><Textarea name="notes" rows={2} /></Field>
                  <div><SubmitButton size="sm">Guardar día</SubmitButton></div>
                </ActionForm>
              )}
              {ol.length > 1 && <div className="mt-4"><ProgressChart data={chart} series={[{ key: "meta", label: "% de la meta administrada" }]} goal={80} /></div>}
              {ol.length > 0 ? (
                <div className="mt-3">
                  <Table head={["Día", "Administrado", "% meta", "Residuo", "Glucosa", "Tolerancia"]}>
                    {[...ol].reverse().map((l) => {
                      const a = l.delivered_ml != null ? dayAdherence(Number(l.delivered_ml), vol) : null;
                      return (
                        <tr key={l.id}>
                          <Td>{fmtDate(l.day)}</Td><Td>{l.delivered_ml ?? "—"} mL</Td>
                          <Td>{a ? <Badge tone={a.tone === "normal" ? "primary" : a.tone === "limite" ? "warn" : "danger"}>{a.pct} %</Badge> : "—"}</Td>
                          <Td>{l.residual_ml ?? "—"}</Td><Td>{l.glucose ?? "—"}</Td><Td>{l.tolerance.join(", ") || "Buena"}</Td>
                        </tr>
                      );
                    })}
                  </Table>
                </div>
              ) : <p className="mt-2 text-sm text-muted">Sin registros todavía.</p>}
            </details>
          </Card>
        );
      })}

      <Card title={current ? "Nueva orden (reemplaza o complementa la activa)" : "Nueva orden de soporte nutricional"}>
        {list.length === 0 && <p className="mb-4 text-sm text-muted">Calcula nutrición enteral (fórmulas poliméricas, oligoméricas, monoméricas o especializadas), parenteral o mixta con alertas de seguridad, y registra cada día lo que realmente se administró.</p>}
        <SupportForm action={saveOrder.bind(null, id)} weightKg={last?.weight_kg ? Number(last.weight_kg) : null} />
      </Card>

      {list.length === 0 && <Empty>Este paciente no tiene soporte nutricional registrado.</Empty>}
    </div>
  );
}

function Item({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-xl bg-surface-2 p-2.5">
      <dt className="text-xs text-muted">{k}</dt>
      <dd className="font-semibold">{v}</dd>
    </div>
  );
}
