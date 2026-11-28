"use client";
import { useMemo, useState } from "react";
import { ActionForm, SubmitButton, type FormState } from "./form";
import { Alert, Field, Input, Select, Textarea, cn } from "./ui";
import { ENTERAL_ACCESS, ENTERAL_TYPES, PARENTERAL_ACCESS, parenteralFromGoals, type EnteralType } from "@/lib/nutrition/support";
import { computeOrder, orderSchema } from "@/lib/nutrition/support-order";

type Route = "enteral" | "parenteral" | "mixta";
const num = (v: string) => (v === "" ? 0 : Number(v.replace(",", ".")));
const fmt = (v: number | null | undefined, unit = "") => (v == null ? "—" : `${v.toLocaleString("es-MX")}${unit ? ` ${unit}` : ""}`);

/** Orden de soporte nutricional con cálculo en vivo. Al guardar, el servidor vuelve a calcular con el mismo código. */
export function SupportForm({ action, weightKg, defaultRoute = "enteral" }: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>; weightKg: number | null; defaultRoute?: Route;
}) {
  const [route, setRoute] = useState<Route>(defaultRoute);
  const [w, setW] = useState(String(weightKg ?? ""));
  const [perKg, setPerKg] = useState({ kcal: "25", prot: "1.3", fluid: "30" });
  const weight = num(w);
  const goals = { kcal: Math.round(weight * num(perKg.kcal)), protein_g: Math.round(weight * num(perKg.prot)), fluid_ml: Math.round(weight * num(perKg.fluid)) };
  const [share, setShare] = useState("50");

  const [en, setEn] = useState({ type: "polimerica_estandar" as EnteralType, access: "sng", method: "continua", hours: "24", feeds: "6", startRate: "20", stepRate: "20", stepHours: "8", kcalPerMl: "", proteinGPerL: "" });
  const [pn, setPn] = useState({ access: "cvc", hours: "24", dexPct: "50", dexMl: "", aaPct: "10", aaMl: "", lipPct: "20", lipMl: "", otherMl: "", meq: "" });
  const [notes, setNotes] = useState("");

  const fillParenteral = () => {
    const f = route === "mixta" ? 1 - num(share) / 100 : 1;
    const v = parenteralFromGoals({ kcal: goals.kcal * f, protein_g: goals.protein_g * f, fluid_ml: goals.fluid_ml * f }, { dexPct: num(pn.dexPct), aaPct: num(pn.aaPct), lipPct: num(pn.lipPct) });
    setPn((p) => ({ ...p, dexMl: String(v.dextrose.ml), aaMl: String(v.aminoacids.ml), lipMl: String(v.lipids.ml) }));
  };

  const payload = {
    route, weightKg: weight, goals, enteralShare: route === "mixta" ? num(share) / 100 : undefined, notes: notes || undefined,
    enteral: route === "parenteral" ? undefined : {
      type: en.type, access: en.access, method: en.method, hours: num(en.hours) || undefined, feeds: num(en.feeds) || undefined,
      startRate: num(en.startRate) || undefined, stepRate: num(en.stepRate) || undefined, stepHours: num(en.stepHours) || undefined,
      kcalPerMl: num(en.kcalPerMl) || undefined, proteinGPerL: num(en.proteinGPerL) || undefined,
    },
    parenteral: route === "enteral" ? undefined : {
      access: pn.access, hours: num(pn.hours), dextrose: { pct: num(pn.dexPct), ml: num(pn.dexMl) }, aminoacids: { pct: num(pn.aaPct), ml: num(pn.aaMl) },
      lipids: { pct: num(pn.lipPct), ml: num(pn.lipMl) }, otherMl: num(pn.otherMl) || undefined, electrolytesMeq: num(pn.meq) || undefined,
    },
  };
  const calc = useMemo(() => {
    const p = orderSchema.safeParse(payload);
    return p.success ? computeOrder(p.data) : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(payload)]);
  const t = ENTERAL_TYPES[en.type];
  const alerts = [...(calc?.enteral?.alerts ?? []), ...(calc?.parenteral?.alerts ?? [])];

  return (
    <ActionForm action={action} className="grid gap-5">
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Vía">
        {(["enteral", "parenteral", "mixta"] as Route[]).map((r) => (
          <button key={r} type="button" role="radio" aria-checked={route === r} onClick={() => setRoute(r)}
            className={cn("min-h-10 rounded-full border px-4 text-sm font-semibold capitalize", route === r ? "border-primary bg-primary-soft text-primary" : "border-border hover:bg-surface-2")}>
            {r === "mixta" ? "Mixta (enteral + parenteral)" : r}
          </button>
        ))}
      </div>

      <fieldset className="grid gap-3">
        <legend className="mb-1 text-sm font-semibold">Metas</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Peso de cálculo (kg)" hint="Actual, ajustado o ideal según el caso"><Input value={w} onChange={(e) => setW(e.target.value)} inputMode="decimal" required /></Field>
          <Field label="Energía (kcal/kg)"><Input value={perKg.kcal} onChange={(e) => setPerKg({ ...perKg, kcal: e.target.value })} inputMode="decimal" /></Field>
          <Field label="Proteína (g/kg)"><Input value={perKg.prot} onChange={(e) => setPerKg({ ...perKg, prot: e.target.value })} inputMode="decimal" /></Field>
          <Field label="Líquidos (mL/kg)"><Input value={perKg.fluid} onChange={(e) => setPerKg({ ...perKg, fluid: e.target.value })} inputMode="decimal" /></Field>
        </div>
        <p className="text-sm text-muted">Meta: <strong className="text-text">{fmt(goals.kcal, "kcal")}</strong> · <strong className="text-text">{fmt(goals.protein_g, "g proteína")}</strong> · <strong className="text-text">{fmt(goals.fluid_ml, "mL")}</strong>
          {weight > 0 && <button type="button" className="ml-2 font-semibold text-primary hover:underline" onClick={() => setPerKg({ kcal: "25", prot: "1.3", fluid: "30" })}>Usar 25 kcal · 1.3 g · 30 mL</button>}
        </p>
        {route === "mixta" && (
          <Field label={`Parte que cubre la enteral: ${share} %`}><input type="range" min={10} max={90} step={5} value={share} onChange={(e) => setShare(e.target.value)} className="w-full accent-[var(--primary)]" /></Field>
        )}
      </fieldset>

      {route !== "parenteral" && (
        <fieldset className="grid gap-3 rounded-2xl border border-border p-4">
          <legend className="px-1 text-sm font-semibold">Enteral</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Tipo de fórmula">
              <Select value={en.type} onChange={(e) => setEn({ ...en, type: e.target.value as EnteralType, kcalPerMl: "", proteinGPerL: "" })}>
                {["Polimérica", "Oligomérica", "Monomérica", "Especializada"].map((g) => (
                  <optgroup key={g} label={g}>
                    {(Object.keys(ENTERAL_TYPES) as EnteralType[]).filter((k) => ENTERAL_TYPES[k].group === g).map((k) => <option key={k} value={k}>{ENTERAL_TYPES[k].label}</option>)}
                  </optgroup>
                ))}
              </Select>
            </Field>
            <Field label="Acceso">
              <Select value={en.access} onChange={(e) => setEn({ ...en, access: e.target.value })}>
                {Object.entries(ENTERAL_ACCESS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </Field>
            <Field label="Método">
              <Select value={en.method} onChange={(e) => setEn({ ...en, method: e.target.value })}>
                <option value="continua">Infusión continua</option><option value="intermitente">Intermitente</option><option value="bolo">Bolos</option>
              </Select>
            </Field>
            <Field label="kcal/mL de la fórmula" hint={`Típico: ${t.kcalPerMl}`}><Input value={en.kcalPerMl} placeholder={String(t.kcalPerMl)} onChange={(e) => setEn({ ...en, kcalPerMl: e.target.value })} inputMode="decimal" /></Field>
            <Field label="Proteína (g/L)" hint={`Típico: ${t.proteinGPerL}`}><Input value={en.proteinGPerL} placeholder={String(t.proteinGPerL)} onChange={(e) => setEn({ ...en, proteinGPerL: e.target.value })} inputMode="decimal" /></Field>
            {en.method === "continua" ? (
              <Field label="Horas de infusión"><Input value={en.hours} onChange={(e) => setEn({ ...en, hours: e.target.value })} inputMode="numeric" /></Field>
            ) : (
              <Field label="Tomas al día"><Input value={en.feeds} onChange={(e) => setEn({ ...en, feeds: e.target.value })} inputMode="numeric" /></Field>
            )}
            {en.method === "continua" && (
              <>
                <Field label="Inicio (mL/h)"><Input value={en.startRate} onChange={(e) => setEn({ ...en, startRate: e.target.value })} inputMode="decimal" /></Field>
                <Field label="Aumento (mL/h)"><Input value={en.stepRate} onChange={(e) => setEn({ ...en, stepRate: e.target.value })} inputMode="decimal" /></Field>
                <Field label="Cada (horas)"><Input value={en.stepHours} onChange={(e) => setEn({ ...en, stepHours: e.target.value })} inputMode="decimal" /></Field>
              </>
            )}
          </div>
        </fieldset>
      )}

      {route !== "enteral" && (
        <fieldset className="grid gap-3 rounded-2xl border border-border p-4">
          <legend className="px-1 text-sm font-semibold">Parenteral</legend>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label="Acceso">
              <Select value={pn.access} onChange={(e) => setPn({ ...pn, access: e.target.value })}>
                {Object.entries(PARENTERAL_ACCESS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </Field>
            <Field label="Horas de infusión"><Input value={pn.hours} onChange={(e) => setPn({ ...pn, hours: e.target.value })} inputMode="numeric" /></Field>
            <Field label="Otros volúmenes (mL)" hint="Electrolitos, agua, vitaminas"><Input value={pn.otherMl} onChange={(e) => setPn({ ...pn, otherMl: e.target.value })} inputMode="decimal" /></Field>
            <Field label="Electrolitos (mEq)" hint="Na + K + Ca + Mg"><Input value={pn.meq} onChange={(e) => setPn({ ...pn, meq: e.target.value })} inputMode="decimal" /></Field>
            <Field label="Dextrosa (%)"><Input value={pn.dexPct} onChange={(e) => setPn({ ...pn, dexPct: e.target.value })} inputMode="decimal" /></Field>
            <Field label="Dextrosa (mL)"><Input value={pn.dexMl} onChange={(e) => setPn({ ...pn, dexMl: e.target.value })} inputMode="decimal" /></Field>
            <Field label="Aminoácidos (%)"><Input value={pn.aaPct} onChange={(e) => setPn({ ...pn, aaPct: e.target.value })} inputMode="decimal" /></Field>
            <Field label="Aminoácidos (mL)"><Input value={pn.aaMl} onChange={(e) => setPn({ ...pn, aaMl: e.target.value })} inputMode="decimal" /></Field>
            <Field label="Lípidos (%)">
              <Select value={pn.lipPct} onChange={(e) => setPn({ ...pn, lipPct: e.target.value })}><option value="10">10 %</option><option value="20">20 %</option><option value="30">30 %</option></Select>
            </Field>
            <Field label="Lípidos (mL)"><Input value={pn.lipMl} onChange={(e) => setPn({ ...pn, lipMl: e.target.value })} inputMode="decimal" /></Field>
            <div className="col-span-2 flex items-end">
              <button type="button" onClick={fillParenteral} disabled={!weight} className="min-h-10 rounded-full border border-primary px-4 text-sm font-semibold text-primary hover:bg-primary-soft disabled:opacity-50">Calcular volúmenes desde las metas</button>
            </div>
          </div>
        </fieldset>
      )}

      <section aria-live="polite" className="grid gap-3 rounded-2xl bg-surface-2 p-4">
        <p className="text-sm font-semibold">Resultado</p>
        {!calc && <p className="text-sm text-muted">Completa peso, metas y {route === "enteral" ? "la fórmula" : "los volúmenes"} para ver el cálculo.</p>}
        {calc?.enteral && (
          <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <R k="Volumen total" v={fmt(calc.enteral.volume_ml, "mL/día")} />
            {calc.enteral.rate_ml_h != null ? <R k="Velocidad meta" v={fmt(calc.enteral.rate_ml_h, "mL/h")} /> : <R k="Por toma" v={fmt(calc.enteral.per_feed_ml, "mL")} />}
            <R k="Energía · proteína" v={`${fmt(calc.enteral.kcal)} kcal · ${fmt(calc.enteral.protein_g)} g`} />
            <R k="Por kg" v={`${calc.enteral.kcal_per_kg} kcal · ${calc.enteral.protein_per_kg} g`} />
            <R k="Agua libre" v={fmt(calc.enteral.free_water_ml, "mL")} />
            <R k="Agua extra (lavados)" v={fmt(calc.enteral.flush_ml, "mL/día")} />
            {calc.enteral.protein_gap_g > 0 && <R k="Módulo proteico" v={fmt(calc.enteral.protein_gap_g, "g/día")} />}
            {calc.enteral.steps.length > 1 && <R k="Progresión" v={calc.enteral.steps.map((s) => `${s.rate}`).join(" → ") + " mL/h"} wide />}
          </dl>
        )}
        {calc?.parenteral && (
          <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <R k="Volumen · velocidad" v={`${fmt(calc.parenteral.volume_ml)} mL · ${fmt(calc.parenteral.rate_ml_h)} mL/h`} />
            <R k="Energía total" v={`${fmt(calc.parenteral.kcal)} kcal (${calc.parenteral.kcal_per_kg}/kg)`} />
            <R k="kcal no proteicas / g N" v={`${fmt(calc.parenteral.npc_n_ratio)}:1`} />
            <R k="VIG" v={`${calc.parenteral.gir} mg/kg/min`} />
            <R k="Osmolaridad" v={fmt(calc.parenteral.osmolarity, "mOsm/L")} />
            <R k="Proteína" v={`${fmt(calc.parenteral.aminoacids_g)} g (${calc.parenteral.protein_per_kg}/kg)`} />
            <R k="Lípidos" v={`${fmt(calc.parenteral.lipids_g)} g (${calc.parenteral.lipids_per_kg}/kg)`} />
            <R k="HC · P · L" v={`${calc.parenteral.dist.cho} · ${calc.parenteral.dist.prot} · ${calc.parenteral.dist.lip} %`} />
          </dl>
        )}
        {alerts.map((a, i) => <Alert key={i} tone={a.level === "danger" ? "danger" : a.level === "warn" ? "warn" : "info"}>{a.text}</Alert>)}
      </section>

      <Field label="Indicaciones y observaciones"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} /></Field>
      <p className="text-xs text-muted">Propuesta de cálculo nutricio: valídala con el equipo médico tratante antes de indicarla. Los valores de las fórmulas son típicos; ajústalos a la marca que uses.</p>
      <div><SubmitButton>Guardar orden</SubmitButton></div>
    </ActionForm>
  );
}

function R({ k, v, wide }: { k: string; v: string; wide?: boolean }) {
  return (
    <div className={cn("rounded-xl bg-surface p-2.5", wide && "col-span-2 sm:col-span-4")}>
      <dt className="text-xs text-muted">{k}</dt>
      <dd className="tabular font-semibold">{v}</dd>
    </div>
  );
}
