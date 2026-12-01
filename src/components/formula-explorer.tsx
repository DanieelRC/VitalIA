"use client";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Field, Input, Select, cn } from "./ui";
import { FormulaResultCard } from "./formula-result";
import { CATEGORY_LABEL, FORMULAS, INPUTS, runFormula, type Category, type InputKey, type Values } from "@/lib/nutrition/registry";

/**
 * Todas las fórmulas del registro con un solo formulario: se elige la fórmula, se capturan sus datos y el resultado
 * se calcula al instante. Los datos comunes (sexo, edad, peso, talla…) se conservan al cambiar de fórmula.
 */
export type ExplorerState = { id?: string; values: Values };

export function FormulaExplorer({ base = {}, suggested = [], state, onState }: { base?: Values; suggested?: string[]; state?: ExplorerState; onState?: (s: ExplorerState) => void }) {
  const [query, setQuery] = useState("");
  const mine = suggested.filter((s) => FORMULAS.some((d) => d.id === s));
  const [cat, setCat] = useState<Category | "todas" | "mine">(mine.length ? "mine" : "todas");
  // Controlado desde la calculadora (para guardar y restaurar) o con estado propio
  const [own, setOwn] = useState<ExplorerState>({ values: {} });
  const cur = state ?? own;
  const id = cur.id ?? mine[0] ?? FORMULAS[0].id, values = cur.values;
  const emit = (next: ExplorerState) => (onState ? onState(next) : setOwn(next));
  const setId = (v: string) => emit({ ...cur, id: v });
  const list = useMemo(() => {
    const q = query.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
    return (cat === "mine" ? mine.map((m) => FORMULAS.find((d) => d.id === m)!) : FORMULAS).filter((d) => (cat === "todas" || cat === "mine" || d.category === cat) && (!q || `${d.label} ${d.source}`.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").includes(q)));
  }, [query, cat, mine]);
  const def = FORMULAS.find((d) => d.id === id) ?? FORMULAS[0];
  // Sexo, peso, talla y edad vienen de los datos base de la calculadora (arriba); aquí solo se captura lo demás
  const shared = new Set(Object.keys(base));
  const all = { ...base, ...values };
  const res = runFormula(def.id, all);
  const set = (k: InputKey, v: string) => emit({ ...cur, id, values: { ...values, [k]: v === "" ? undefined : INPUTS[k].options ? v : Number(v) } });

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,20rem)_1fr]">
      <div className="grid content-start gap-2">
        <label className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar fórmula o autor…" aria-label="Buscar fórmula" className="pl-9" />
        </label>
        <Select value={cat} onChange={(e) => setCat(e.target.value as Category | "todas" | "mine")} aria-label="Categoría">
          {mine.length > 0 && <option value="mine">Mi especialidad ({mine.length})</option>}
          <option value="todas">Todas las categorías ({FORMULAS.length})</option>
          {(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
        </Select>
        <ul className="grid max-h-[28rem] gap-1 overflow-y-auto overscroll-contain pr-1" role="listbox" aria-label="Fórmulas">
          {list.map((d) => (
            <li key={d.id}>
              <button type="button" role="option" aria-selected={d.id === def.id} onClick={() => setId(d.id)}
                className={cn("w-full rounded-xl px-3 py-2 text-left text-sm transition-colors", d.id === def.id ? "bg-primary-soft font-semibold text-primary" : "hover:bg-surface-2")}>
                {d.label}<span className="block text-[11px] font-normal text-muted">{d.source}</span>
              </button>
            </li>
          ))}
          {!list.length && <li className="px-3 py-2 text-sm text-muted">Sin coincidencias.</li>}
        </ul>
      </div>

      <div className="grid content-start gap-4">
        <div className="grid gap-3 rounded-2xl border border-border bg-surface p-4 sm:grid-cols-2">
          <p className="text-sm font-semibold sm:col-span-2">{def.label}</p>
          {def.inputs.some((k) => shared.has(k)) && <p className="text-xs text-muted sm:col-span-2">Usa {def.inputs.filter((k) => shared.has(k)).map((k) => INPUTS[k].label.toLowerCase()).join(", ")} de los datos base de arriba.</p>}
          {[...def.inputs, ...(def.optional ?? [])].filter((k) => !shared.has(k)).map((k) => {
            const d = INPUTS[k], optional = !def.inputs.includes(k);
            return (
              <Field key={k} label={`${d.label}${d.unit ? ` (${d.unit})` : ""}${optional ? " · opcional" : ""}`}>
                {d.options ? (
                  <Select value={String(values[k] ?? "")} onChange={(e) => set(k, e.target.value)}>
                    <option value="">Elige…</option>{d.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </Select>
                ) : <Input type="number" inputMode="decimal" step={d.step ?? "any"} min={d.min} max={d.max} value={values[k] === undefined ? "" : String(values[k])} onChange={(e) => set(k, e.target.value)} />}
              </Field>
            );
          })}
        </div>
        {res.result ? <FormulaResultCard def={def} result={res.result} />
          : <p className="rounded-xl bg-surface-2 px-3.5 py-2.5 text-sm text-muted">{res.error ?? `Captura: ${res.missing?.map((k) => INPUTS[k].label.toLowerCase()).join(", ")}.`}</p>}
      </div>
    </div>
  );
}
