import type { FormulaDef, FormulaResult, Tone } from "@/lib/nutrition/registry";
import { cn } from "./ui";

const TONE: Record<Tone, string> = {
  normal: "bg-primary-soft text-primary",
  limite: "bg-warn-soft text-warn",
  bajo: "bg-info-soft text-info",
  alto: "bg-danger-soft text-danger",
};

/** Resultado de una fórmula del registro: cifra, interpretación, fórmula con los valores sustituidos y fuente. */
export function FormulaResultCard({ def, result, className }: { def: Pick<FormulaDef, "label" | "source">; result: FormulaResult; className?: string }) {
  const value = result.display ?? `${result.value.toLocaleString("es-MX", { maximumFractionDigits: 2 })}${result.unit ? ` ${result.unit}` : ""}`;
  return (
    <article className={cn("flex flex-col gap-2 rounded-2xl border border-border bg-surface p-4 shadow-soft", className)}>
      <h3 className="text-sm font-semibold leading-snug">{def.label}</h3>
      <p className="font-display text-2xl font-extrabold tabular leading-none">{value}</p>
      {result.interpretation && (
        <p className={cn("self-start rounded-full px-2.5 py-1 text-xs font-semibold", TONE[result.tone ?? "normal"])}>{result.interpretation}</p>
      )}
      {result.extra?.length ? (
        <dl className="grid gap-0.5 text-xs">
          {result.extra.map((e) => <div key={e.label} className="flex justify-between gap-2"><dt className="text-muted">{e.label}</dt><dd className="tabular text-right font-medium">{e.value}</dd></div>)}
        </dl>
      ) : null}
      <p className="formula break-words rounded-lg bg-surface-2 px-2 py-1.5 text-[11px] leading-relaxed text-muted">{result.formula}</p>
      {result.notes?.map((n) => <p key={n} className="text-[11px] text-muted">{n}</p>)}
      <p className="mt-auto text-[11px] text-muted/80">{def.source}</p>
    </article>
  );
}
