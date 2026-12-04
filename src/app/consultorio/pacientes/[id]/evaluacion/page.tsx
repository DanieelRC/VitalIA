import Link from "next/link";
import { FormulaResultCard } from "@/components/formula-result";
import { Badge, Card, Empty, Field, fmtDate, Input, Select } from "@/components/ui";
import { KIND_LABEL } from "@/lib/calc-kinds";
import { getClinicSpecialties, getPatient } from "@/lib/data";
import { activeSpecialties, extraInputsFor, SPECIALTY_LABEL, suggestedFormulaIds } from "@/lib/specialties";
import { patientValues } from "@/lib/nutrition/patient-values";
import { CATEGORY_LABEL, evaluateAll, FORMULAS, INPUTS, type Category, type InputKey, type Values } from "@/lib/nutrition/registry";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Evaluación completa" };

/** Datos que no están en el expediente y se pueden agregar aquí para calcular más (no se guardan). */
const BASE_EXTRA: InputKey[] = ["actividad_iom", "enfermedad_aguda", "complexion", "peso_teorico", "peso_anterior", "periodo", "largo_pierna", "hemienvergadura", "rodilla_maleolo", "prealbumina", "linfocitos", "transferrina", "creatinina_orina", "creatinina_esperada"];

export default async function Evaluacion({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ id }, q] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const [p, anthro, progress, labs, specialties, calcs] = await Promise.all([
    getPatient(id),
    supabase.from("anthropometry").select("measured_at, weight_kg, height_cm, circumferences, skinfolds, diameters, bia, lengths").eq("patient_id", id).order("measured_at", { ascending: false }).order("created_at", { ascending: false }).limit(20),
    supabase.from("progress_logs").select("logged_at, weight_kg").eq("patient_id", id).not("weight_kg", "is", null).order("logged_at", { ascending: false }).limit(60),
    supabase.from("lab_results").select("taken_on, values").eq("patient_id", id).order("taken_on", { ascending: false }).limit(1).maybeSingle(),
    getClinicSpecialties(),
    supabase.from("calculations").select("id, kind, title, note, created_at, results").eq("patient_id", id).order("created_at", { ascending: false }).limit(30),
  ]);
  const active = activeSpecialties(specialties, p.eval_profile);
  const EXTRA = [...new Set([...extraInputsFor(active), ...BASE_EXTRA])].filter((k): k is InputKey => k in INPUTS);
  const rows = anthro.data ?? [];
  const latest = rows[0] ?? null;
  const history = [
    ...rows.filter((r) => r.weight_kg).map((r) => ({ date: r.measured_at as string, kg: Number(r.weight_kg) })),
    ...(progress.data ?? []).map((r) => ({ date: r.logged_at as string, kg: Number(r.weight_kg) })),
  ];
  const { values, source } = patientValues(p, latest, history, (labs.data?.values as Record<string, number>) ?? null);

  // Lo que el nutriólogo agrega en el formulario (solo para este cálculo)
  const added: Values = {};
  for (const k of EXTRA) if (q[k]) added[k] = INPUTS[k].options ? q[k] : Number(q[k]);
  const all = { ...values, ...added };
  const results = evaluateAll(all);
  // Primero lo de la especialidad; el resto se agrupa por categoría
  const suggestedIds = suggestedFormulaIds(active);
  const suggested = suggestedIds.flatMap((sid) => results.filter((r) => r.def.id === sid));
  const byCat = new Map<Category, typeof results>();
  for (const r of results) if (!suggested.includes(r)) byCat.set(r.def.category, [...(byCat.get(r.def.category) ?? []), r]);

  // Qué datos faltan más seguido para calcular otras fórmulas
  const done = new Set(results.map((r) => r.def.id));
  const unlock = new Map<InputKey, number>();
  for (const d of FORMULAS) {
    if (done.has(d.id)) continue;
    const miss = d.inputs.filter((k) => all[k] === undefined);
    if (miss.length === 1) unlock.set(miss[0], (unlock.get(miss[0]) ?? 0) + 1);
  }
  const hints = [...unlock].sort((a, b) => b[1] - a[1]).slice(0, 6);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm text-muted">
          {latest ? <>Con la medición del <strong className="text-text">{fmtDate(latest.measured_at)}</strong>{labs.data ? <> y laboratorios del <strong className="text-text">{fmtDate(labs.data.taken_on)}</strong></> : null}. Se calculan solas {results.length} fórmulas.</> : "Aún no hay mediciones."}
        </p>
        <Link href={`/consultorio/pacientes/${id}/antropometria`} className="text-sm font-semibold text-primary hover:underline">Capturar medición</Link>
      </div>

      {!latest || !values.sexo || !values.edad ? (
        <Empty>Para la evaluación completa registra el sexo y la fecha de nacimiento del paciente y al menos una medición con peso y talla.</Empty>
      ) : null}

      {hints.length > 0 && (
        <p className="rounded-xl bg-surface-2 px-3.5 py-2.5 text-sm text-muted">
          Con un dato más calculas más: {hints.map(([k, n], i) => <span key={k}>{i ? " · " : ""}<strong className="text-text">{INPUTS[k].label.toLowerCase()}</strong> (+{n})</span>)}.
        </p>
      )}

      <details className="rounded-2xl border border-border bg-surface p-4" open={Object.keys(added).length > 0}>
        <summary className="cursor-pointer text-sm font-semibold">Agregar datos para esta evaluación <span className="font-normal text-muted">(no se guardan en el expediente)</span></summary>
        <form className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {EXTRA.map((k) => {
            const d = INPUTS[k];
            return (
              <Field key={k} label={`${d.label}${d.unit ? ` (${d.unit})` : ""}`}>
                {d.options ? (
                  <Select name={k} defaultValue={q[k] ?? ""}><option value="">—</option>{d.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>
                ) : <Input name={k} type="number" inputMode="decimal" step={d.step ?? "any"} min={d.min} max={d.max} defaultValue={q[k] ?? ""} />}
              </Field>
            );
          })}
          <div className="flex items-end"><button className="min-h-10 rounded-full bg-primary px-4 text-sm font-semibold text-primary-fg">Recalcular</button></div>
        </form>
      </details>

      {suggested.length > 0 && (
        <Card title={`Para tu especialidad · ${active!.map((a) => SPECIALTY_LABEL[a]).join(", ")}`}>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {suggested.map(({ def, result }) => <FormulaResultCard key={def.id} def={def} result={result} />)}
          </div>
        </Card>
      )}

      {(Object.keys(CATEGORY_LABEL) as Category[]).filter((c) => byCat.has(c)).map((c) => (
        <Card key={c} title={CATEGORY_LABEL[c]}>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {byCat.get(c)!.map(({ def, result }) => <FormulaResultCard key={def.id} def={def} result={result} />)}
          </div>
        </Card>
      ))}

      <Card title="Cálculos guardados" actions={<Link href="/consultorio/formulas" className="text-sm font-semibold text-primary">Abrir calculadora</Link>}>
        {!calcs.data?.length ? <p className="text-sm text-muted">Sin cálculos guardados. En la calculadora elige a este paciente y usa «Guardar».</p> : (
          <ul className="divide-y divide-border">
            {calcs.data.map((c) => {
              const res = ((c.results as { items?: { label: string; value: string }[] })?.items ?? []);
              return (
                <li key={c.id} className="py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/consultorio/formulas?calc=${c.id}`} className="font-semibold hover:text-primary">{c.title}</Link>
                    <Badge tone="info">{KIND_LABEL[c.kind as string] ?? c.kind}</Badge>
                    <span className="text-xs text-muted">{fmtDate(c.created_at)}</span>
                    {(c.kind === "energia" || c.kind === "macros") && <Link href={`/consultorio/pacientes/${id}/plan/nuevo?calc=${c.id}`} className="ml-auto text-xs font-semibold text-primary">Usar en un plan nuevo</Link>}
                  </div>
                  {res.length > 0 && <dl className="mt-1 grid gap-x-4 text-xs sm:grid-cols-2">{res.slice(0, 8).map((r) => <div key={r.label} className="flex justify-between gap-2"><dt className="text-muted">{r.label}</dt><dd className="tabular text-right font-medium">{r.value}</dd></div>)}</dl>}
                  {c.note && <p className="mt-1 text-xs">{c.note}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {Object.keys(source).length > 0 && (
        <p className="text-xs text-muted">
          Datos usados: {(Object.keys(source) as InputKey[]).map((k, i) => <span key={k}>{i ? " · " : ""}{INPUTS[k].label.toLowerCase()} {INPUTS[k].options?.find((o) => o.value === String(values[k]))?.label.toLowerCase() ?? String(values[k])}{INPUTS[k].unit && !INPUTS[k].options ? ` ${INPUTS[k].unit}` : ""}</span>)}.
          Las interpretaciones son orientativas y no sustituyen el juicio clínico.
        </p>
      )}
    </div>
  );
}
