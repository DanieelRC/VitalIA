"use client";
import { Dumbbell, TriangleAlert, CircleCheck } from "lucide-react";
import {
  applySportMidpoints, ATHLETE_GOALS, gkgWarnings, solveGkg, sportRanges, TRAINING_LOADS,
  type AthleteGoal, type GkgState, type MacroKey, type TrainingLoad,
} from "@/lib/nutrition";
import { cn } from "@/components/ui";
import { MACRO_META, NumField } from "./macro-studio";

export type MacroMode = "porcentaje" | "gkg";
const SLIDER_MAX: Record<MacroKey, number> = { protein: 3.5, fat: 3, carbs: 14 };

/** Selector «Porcentaje | Gramos por kilo» del paso de macronutrientes. */
export function MacroModeToggle({ mode, onChange }: { mode: MacroMode; onChange: (m: MacroMode) => void }) {
  return (
    <div className="inline-flex rounded-full border border-border bg-surface-2 p-0.5" role="tablist" aria-label="Forma de distribuir los macronutrientes">
      {([["porcentaje", "% de la energía"], ["gkg", "Gramos por kilo"]] as const).map(([k, l]) => (
        <button key={k} type="button" role="tab" aria-selected={mode === k} onClick={() => onChange(k)}
          className={cn("rounded-full px-4 py-1.5 text-sm font-semibold transition-colors", mode === k ? "bg-field text-field-fg shadow-soft" : "text-muted hover:text-text")}>{l}</button>
      ))}
    </div>
  );
}

/**
 * Macros en g/kg (nutrición deportiva): proteína e hidratos se fijan en g/kg; el macro marcado como
 * «resto» absorbe la energía que falta. Sin «resto», la energía del plan es la suma de los gramos.
 */
export function MacroGkgStudio({ value, onChange, targetKcal, weightKg, leanKg }: {
  value: GkgState; onChange: (s: GkgState) => void; targetKcal: number; weightKg: number; leanKg?: number;
}) {
  const refKg = value.ref === "mlg" && leanKg ? leanKg : weightKg;
  const s = solveGkg(value, targetKcal, refKg);
  const warnings = gkgWarnings(value, s);
  const ranges = sportRanges(value.load, value.goal);
  const set = (patch: Partial<GkgState>) => onChange({ ...value, ...patch });
  const setGkg = (k: MacroKey, v: number) => set({ gkg: { ...value.gkg, [k]: Math.round(v * 100) / 100 } });
  const refLabel = value.ref === "mlg" && leanKg ? `${leanKg} kg de masa libre de grasa` : `${weightKg} kg de peso`;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
      <div className="grid gap-3">
        <div className="flex flex-wrap items-end gap-2 [&>label]:min-w-0 [&>label]:flex-1 [&>label]:basis-40 [&_select]:w-full">
          <label className="grid gap-1 text-xs font-medium text-muted">Carga de entrenamiento
            <select value={value.load} onChange={(e) => set({ load: e.target.value as TrainingLoad })} className="h-9 rounded-lg border border-border bg-surface px-2 text-sm text-text">
              {TRAINING_LOADS.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted">Objetivo
            <select value={value.goal} onChange={(e) => set({ goal: e.target.value as AthleteGoal })} className="h-9 rounded-lg border border-border bg-surface px-2 text-sm text-text">
              {ATHLETE_GOALS.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted">g/kg de
            <select value={value.ref} onChange={(e) => set({ ref: e.target.value as GkgState["ref"] })} className="h-9 rounded-lg border border-border bg-surface px-2 text-sm text-text">
              <option value="peso">Peso</option>
              <option value="mlg" disabled={!leanKg}>Masa libre de grasa{leanKg ? "" : " (sin dato)"}</option>
            </select>
          </label>
          <button type="button" onClick={() => onChange(applySportMidpoints(value))}
            className="h-9 rounded-full border border-border px-3 text-sm font-medium hover:bg-primary-soft/50">Aplicar rango medio</button>
        </div>
        <p className="text-xs text-muted">Calculado sobre {refLabel}. Marca un macronutriente como <b>resto</b> para que complete la energía del paso 1; sin resto, la energía del plan es la suma de los gramos.</p>

        {s.rows.map((r) => {
          const m = MACRO_META[r.key], [lo, hi] = ranges[r.key], max = SLIDER_MAX[r.key];
          const shown = r.isRest ? r.gkg : value.gkg[r.key];
          const inRange = r.gkg >= lo && r.gkg <= hi;
          return (
            <div key={r.key} className="rounded-2xl border border-border bg-surface p-3 sm:p-4" style={{ ["--c" as string]: m.color }}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="size-3 rounded-full" style={{ background: m.color }} aria-hidden />
                <h3 className="font-display text-base font-bold">{m.label}</h3>
                <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", inRange ? "bg-primary-soft text-primary" : "bg-warn-soft text-warn")} title={`Rango deportivo ${lo}–${hi} g/kg`}>
                  {r.gkg} g/kg · {inRange ? "en rango" : r.gkg < lo ? "bajo" : "alto"}
                </span>
                <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-muted">{r.pct} %</span>
                <span className="tabular ml-auto text-xs text-muted">{r.g} g · {r.kcal} kcal</span>
              </div>

              <div className="relative mt-3 h-7">
                <div className="absolute inset-x-0 top-1/2 h-2.5 -translate-y-1/2 overflow-hidden rounded-full bg-surface-2">
                  <div className="absolute inset-y-0 opacity-30" style={{ left: `${(lo / max) * 100}%`, width: `${((hi - lo) / max) * 100}%`, background: m.color }} />
                  <div className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-150" style={{ width: `${Math.min(100, (shown / max) * 100)}%`, background: m.color }} />
                </div>
                <input type="range" min={0} max={max} step={0.05} value={Math.min(max, shown)} disabled={r.isRest}
                  aria-label={`${m.label} en gramos por kilo`} aria-valuetext={`${shown} g/kg, ${r.g} gramos`}
                  onChange={(e) => setGkg(r.key, Number(e.target.value))} className="macro-slider absolute inset-0" />
              </div>
              <div className="relative h-4 text-[10px] text-muted tabular" aria-hidden>
                <span className="absolute -translate-x-1/2" style={{ left: `${(lo / max) * 100}%` }}>{lo}</span>
                <span className="absolute -translate-x-1/2" style={{ left: `${(hi / max) * 100}%` }}>{hi} g/kg</span>
              </div>

              <div className="mt-1 flex items-center gap-2">
                <NumField label={`${m.label} en gramos por kilo`} value={shown} step={0.05} max={max * 2} suffix="g/kg" disabled={r.isRest || refKg <= 0}
                  onCommit={(v) => setGkg(r.key, v)} className="max-w-36" />
                <NumField label={`${m.label} en gramos`} value={r.g} step={1} suffix="g" disabled={r.isRest || refKg <= 0}
                  onCommit={(v) => refKg > 0 && setGkg(r.key, v / refKg)} className="max-w-32" />
                <button type="button" aria-pressed={r.isRest} onClick={() => set(r.isRest ? { rest: null, gkg: { ...value.gkg, [r.key]: r.gkg || Math.round(((lo + hi) / 2) * 20) / 20 } } : { rest: r.key, gkg: value.rest ? { ...value.gkg, [value.rest]: s.rows.find((x) => x.key === value.rest)!.gkg } : value.gkg })}
                  className={cn("ml-auto h-9 rounded-full border px-3 text-xs font-semibold transition-colors", r.isRest ? "border-primary bg-primary text-primary-fg" : "border-border text-muted hover:border-primary/50 hover:text-text")}>
                  {r.isRest ? "Es el resto" : "Usar como resto"}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <aside className="h-fit rounded-2xl border border-border bg-surface-2/60 p-4 lg:sticky lg:top-4">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted"><Dumbbell className="size-3.5" aria-hidden />Energía del plan</p>
        <p className="tabular mt-1 font-display text-3xl font-extrabold">{s.energy} <span className="text-sm font-semibold text-muted">kcal</span></p>
        <p className="text-xs text-muted">
          {value.rest ? `= energía del paso 1; ${MACRO_META[value.rest].label.toLowerCase()} completa lo que falta.`
            : `Suma de los gramos · ${s.diffKcal === 0 ? "igual que" : `${s.diffKcal > 0 ? "+" : "−"}${Math.abs(s.diffKcal)} kcal vs.`} el paso 1 (${Math.round(targetKcal)} kcal).`}
        </p>
        <div className="mt-3 flex h-10 overflow-hidden rounded-xl bg-surface" role="img" aria-label={s.rows.map((r) => `${MACRO_META[r.key].label} ${r.pct} %`).join(", ")}>
          {s.rows.map((r) => (
            <div key={r.key} style={{ width: `${(r.pct / Math.max(100, s.rows.reduce((a, x) => a + x.pct, 0))) * 100}%`, background: MACRO_META[r.key].color }}
              className="flex items-center justify-center overflow-hidden text-[11px] font-bold text-white transition-[width] duration-200 ease-out-expo">
              {r.pct >= 9 && `${MACRO_META[r.key].short} ${Math.round(r.pct)}`}
            </div>
          ))}
        </div>
        <div className={cn("mt-3 rounded-xl p-3", warnings.length ? "bg-warn-soft text-warn" : "bg-primary-soft text-primary")} role="status" aria-live="polite">
          <p className="flex items-center gap-1.5 font-display text-base font-bold">
            {warnings.length ? <TriangleAlert className="size-4" aria-hidden /> : <CircleCheck className="size-4" aria-hidden />}
            {warnings.length ? "Revisa" : "En rangos deportivos"}
          </p>
          {warnings.length ? <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs leading-relaxed">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
            : <p className="mt-1 text-xs leading-relaxed">Proteína, hidratos y lípidos dentro de los rangos ISSN / ACSM para esta carga y objetivo.</p>}
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-muted">Proteína por comida: {Math.round(0.25 * refKg)}–{Math.round(0.4 * refKg)} g cada 3–4 h. Individualiza según deporte, fase de la temporada y tolerancia.</p>
      </aside>
    </div>
  );
}
