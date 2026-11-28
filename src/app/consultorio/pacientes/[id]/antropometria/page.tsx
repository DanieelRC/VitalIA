import Link from "next/link";
import { ActionForm, ConfirmButton, SubmitButton } from "@/components/form";
import { FormulaResultCard } from "@/components/formula-result";
import { ProgressChart } from "@/components/progress-chart";
import { Somatochart } from "@/components/somatochart";
import { Badge, Card, Empty, Field, fmtDate, Input, Select, Table, Td, Textarea } from "@/components/ui";
import { BMI_SCALE, bodyFatScale, evaluationLabels, waistScale, whrScale, WHTR_SCALE, type Scale } from "@/lib/nutrition";
import { patientValues } from "@/lib/nutrition/patient-values";
import { FORMULA_BY_ID, runFormula } from "@/lib/nutrition/registry";
import { heathCarter } from "@/lib/nutrition/specialty-formulas";
import { FormulaCard } from "@/components/formula";
import { getClinicSpecialties, getPatient } from "@/lib/data";
import {
  activeSpecialties, GROUP_COLUMN, GROUP_TITLE, SPECIALTY_KEYS, SPECIALTY_LABEL, usesRepeatedTakes, visibleMeasures, type Group,
} from "@/lib/specialties";
import { createClient } from "@/lib/supabase/server";
import { todayLocal } from "@/lib/time";
import { deleteMeasurement, saveMeasurement, setEvalProfile } from "./actions";

type J = Record<string, number>;
type Row = {
  id: string; measured_at: string; weight_kg: number | null; height_cm: number | null;
  circumferences: J; skinfolds: J; diameters: J; bia: J; lengths: J | null;
  results: Record<string, { value: number | string; label?: string; method?: string }>;
};
const SIX = ["triceps", "subescapular", "supraespinal", "abdominal", "muslo", "pantorrilla"];
const sum6 = (s: J) => (SIX.every((k) => s?.[k]) ? Math.round(SIX.reduce((a, k) => a + s[k], 0) * 10) / 10 : null);

export default async function Antropometria({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ todas?: string; tomas?: string }> }) {
  const [{ id }, q] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const [{ data }, patient, specialties] = await Promise.all([
    supabase.from("anthropometry").select("*").eq("patient_id", id).order("measured_at", { ascending: false }).order("created_at", { ascending: false }),
    getPatient(id),
    getClinicSpecialties(),
  ]);
  const sex = patient.sex ?? "F";
  const SCALES: Record<string, Scale> = { imc: BMI_SCALE, grasa_pct: bodyFatScale(sex), icc: whrScale(sex), ice: WHTR_SCALE };
  const rows = (data ?? []) as Row[];
  const latest = rows[0];

  const active = activeSpecialties(specialties, patient.eval_profile);
  const sport = !!active?.includes("deportiva") || !active;
  const filled = new Set(rows.flatMap((r) => (Object.keys(GROUP_COLUMN) as Group[]).flatMap((g) => Object.keys(r[GROUP_COLUMN[g]] ?? {}).map((k) => `${g}.${k}`))));
  const showAll = q.todas === "1";
  const measures = visibleMeasures(active, filled, showAll);
  const takes = q.tomas ? q.tomas === "1" : usesRepeatedTakes(active);
  const qs = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams(Object.entries({ todas: q.todas, tomas: q.tomas, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `?${p}`;
  };
  const groups = (["c", "s", "d", "l", "b"] as Group[]).map((g) => ({ g, items: measures.filter((m) => m.group === g) })).filter((x) => x.items.length);

  // Indicadores de especialidad calculados con el registro de fórmulas (deportiva)
  const sportResults = sport && latest
    ? ["somatotipo", "kerr_5c", "suma_6_pliegues", "grasa_yuhasz", "phantom_z"].flatMap((fid) => {
        const { values } = patientValues(patient, latest, [], null);
        const r = runFormula(fid, values).result;
        return r ? [{ def: FORMULA_BY_ID[fid], result: r }] : [];
      })
    : [];
  const somato = [...rows].reverse().flatMap((r) => {
    const c = r.circumferences ?? {}, s = r.skinfolds ?? {}, d = r.diameters ?? {};
    if (!(r.weight_kg && r.height_cm && s.triceps && s.subescapular && s.supraespinal && d.humero && d.femur && c.brazo_contraido && c.pantorrilla && s.pantorrilla)) return [];
    const h = heathCarter({ talla: r.height_cm, peso: r.weight_kg, pt: s.triceps, pse: s.subescapular, pspe: s.supraespinal, humero: d.humero, femur: d.femur, brazoContraido: c.brazo_contraido, pantorrilla: c.pantorrilla, pliegPantorrilla: s.pantorrilla });
    return [{ x: h.x, y: h.y, label: fmtDate(r.measured_at) }];
  });

  const chart = [...rows].reverse().map((r) => ({
    date: fmtDate(r.measured_at, { day: "2-digit", month: "short" }),
    peso: r.weight_kg, grasa: Number(r.results.grasa_pct?.value) || null, cintura: r.circumferences?.cintura ?? null, s6: sum6(r.skinfolds),
  }));
  const hasS6 = chart.some((c) => c.s6);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3 text-sm">
        <p className="text-muted">
          {active ? <>Medidas para: <strong className="text-text">{active.map((a) => SPECIALTY_LABEL[a]).join(", ")}</strong></> : <>Sin especialidad elegida: se muestran todas las medidas. <Link href="/consultorio/ajustes#especialidad" className="font-semibold text-primary hover:underline">Elegir especialidad</Link></>}
        </p>
        <form action={setEvalProfile.bind(null, id)} className="flex items-center gap-2">
          <label htmlFor="eval_profile" className="text-muted">Perfil de este paciente</label>
          <Select id="eval_profile" name="eval_profile" defaultValue={patient.eval_profile ?? ""} className="min-h-9 w-auto py-1 text-sm">
            <option value="">Como el consultorio</option>
            {SPECIALTY_KEYS.map((k) => <option key={k} value={k}>{SPECIALTY_LABEL[k]}</option>)}
          </Select>
          <button className="min-h-9 rounded-full border border-border px-3 font-semibold hover:bg-surface-2">Aplicar</button>
        </form>
      </div>

      <Card
        title="Nueva medición"
        actions={
          <div className="flex flex-wrap gap-3 text-sm">
            {active && <Link href={qs({ todas: showAll ? null : "1" })} className="font-semibold text-primary hover:underline">{showAll ? "Solo mi especialidad" : "Mostrar todas las medidas"}</Link>}
            <Link href={qs({ tomas: takes ? "0" : "1" })} className="font-semibold text-primary hover:underline">{takes ? "Una sola toma" : "Tomas repetidas (ISAK)"}</Link>
          </div>
        }
      >
        <ActionForm action={saveMeasurement.bind(null, id)} resetOnOk className="grid gap-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label="Fecha"><Input type="date" name="measured_at" defaultValue={todayLocal()} /></Field>
            <Field label="Peso (kg)"><Input name="weight_kg" inputMode="decimal" /></Field>
            <Field label="Talla (cm)"><Input name="height_cm" inputMode="decimal" defaultValue={latest?.height_cm ?? ""} /></Field>
          </div>
          {takes && (
            <p className="rounded-xl bg-surface-2 px-3 py-2 text-xs text-muted">
              Anota dos tomas por medida; se guarda la media. Si difieren más de 5 % en pliegues (1 % en el resto), anota una tercera y se usa la mediana. Al guardar verás el error técnico de medición (ETM).
            </p>
          )}
          {groups.map(({ g, items }) => (
            <fieldset key={g}>
              <legend className="mb-2 text-sm font-semibold">{GROUP_TITLE[g]}</legend>
              <div className={takes ? "grid gap-x-6 gap-y-2 xl:grid-cols-2" : "grid grid-cols-2 gap-3 sm:grid-cols-5"}>
                {items.map((m) => takes ? (
                  <div key={m.key} className="grid grid-cols-[minmax(0,1fr)_repeat(3,4.25rem)] items-center gap-1.5">
                    <label htmlFor={`${g}_${m.key}`} className="text-sm leading-tight">{m.label}</label>
                    <Input id={`${g}_${m.key}`} name={`${g}_${m.key}`} inputMode="decimal" placeholder="1.ª" aria-label={`${m.label}, toma 1`} className="px-2 text-center" />
                    <Input name={`${g}_${m.key}__2`} inputMode="decimal" placeholder="2.ª" aria-label={`${m.label}, toma 2`} className="px-2 text-center" />
                    <Input name={`${g}_${m.key}__3`} inputMode="decimal" placeholder="3.ª" aria-label={`${m.label}, toma 3 (opcional)`} className="px-2 text-center" />
                  </div>
                ) : (
                  <Field key={m.key} label={m.label}><Input name={`${g}_${m.key}`} inputMode="decimal" /></Field>
                ))}
              </div>
            </fieldset>
          ))}
          <Field label="Observaciones"><Textarea name="notes" rows={2} /></Field>
          <p className="text-xs text-muted">
            El % de grasa se calcula con el mejor método disponible: Slaughter (menores de 18), Jackson-Pollock 7, Durnin-Womersley, Jackson-Pollock 3 o bioimpedancia.
            {sport && " Con el perfil ISAK completo se calculan también somatotipo, Kerr (5 componentes), Yuhasz y puntajes Z Phantom."}
          </p>
          <div><SubmitButton>Guardar y evaluar</SubmitButton></div>
        </ActionForm>
      </Card>

      {latest && (
        <Card title={`Evaluación · ${fmtDate(latest.measured_at)}`} actions={<Link href={`/consultorio/pacientes/${id}/evaluacion`} className="text-sm font-semibold text-primary hover:underline">Evaluación completa</Link>}>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {Object.entries(latest.results).filter(([k]) => SCALES[k]).map(([k, v]) => (
              <FormulaCard key={k} title={evaluationLabels[k] ?? k} value={Number(v.value)} scale={SCALES[k]} hint={[v.label, v.method].filter(Boolean).join(" · ")} />
            ))}
            {latest.circumferences?.cintura ? <FormulaCard title="Circunferencia de cintura" value={Number(latest.circumferences.cintura)} unit="cm" scale={waistScale(sex)} hint={`Riesgo desde ${sex === "M" ? 90 : 80} cm (IDF)`} /> : null}
          </div>
          <dl className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(latest.results).filter(([k]) => !SCALES[k]).map(([k, v]) => (
              <div key={k} className="rounded-xl bg-surface-2 p-3">
                <dt className="text-xs text-muted">{evaluationLabels[k] ?? k}</dt>
                <dd className="tabular font-display text-lg font-bold">{String(v.value)} {v.label && <Badge tone={/riesgo|obesidad|sobrepeso|bajo|fuera/i.test(v.label) && !/sin riesgo/i.test(v.label) ? "warn" : "primary"}>{v.label}</Badge>}</dd>
                {v.method && <dd className="text-xs text-muted">{v.method}</dd>}
              </div>
            ))}
          </dl>
        </Card>
      )}

      {(sportResults.length > 0 || somato.length > 0) && (
        <Card title="Perfil deportivo (ISAK)">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="grid gap-3 sm:grid-cols-2">
              {sportResults.map(({ def, result }) => <FormulaResultCard key={def.id} def={def} result={result} />)}
            </div>
            {somato.length > 0 && <div className="rounded-2xl bg-surface-2 p-3"><p className="mb-1 text-sm font-semibold">Somatocarta</p><Somatochart points={somato} /></div>}
          </div>
        </Card>
      )}

      <Card title="Evolución">
        <ProgressChart data={chart} series={[{ key: "peso", label: "Peso (kg)" }, { key: "grasa", label: "% grasa" }, { key: "cintura", label: "Cintura (cm)" }, ...(hasS6 ? [{ key: "s6", label: "Σ6 pliegues (mm)" }] : [])]} />
      </Card>

      <Card title="Historial">
        {rows.length ? (
          <Table head={["Fecha", "Peso", "IMC", "% grasa", "Cintura", ...(hasS6 ? ["Σ6"] : []), "ICC", ""]}>
            {rows.map((r) => (
              <tr key={r.id}>
                <Td>{fmtDate(r.measured_at)}</Td><Td>{r.weight_kg ?? "—"}</Td><Td>{String(r.results.imc?.value ?? "—")}</Td>
                <Td>{String(r.results.grasa_pct?.value ?? "—")}</Td><Td>{r.circumferences?.cintura ?? "—"}</Td>
                {hasS6 && <Td>{sum6(r.skinfolds) ?? "—"}</Td>}
                <Td>{String(r.results.icc?.value ?? "—")}</Td>
                <Td><form action={async () => { "use server"; await deleteMeasurement(id, r.id); }}><ConfirmButton message="¿Eliminar medición?">Eliminar</ConfirmButton></form></Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>Sin mediciones.</Empty>}
      </Card>
    </div>
  );
}
