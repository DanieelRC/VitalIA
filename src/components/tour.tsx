"use client";
import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { saveOnboarding } from "@/lib/actions/onboarding";
import { Button } from "./ui";

export type TourStep = { target?: string; title: string; body: string };

/** Primer elemento visible que coincide con el selector (en móvil la barra lateral está oculta). */
function findVisible(selector?: string): HTMLElement | null {
  if (!selector) return null;
  for (const el of document.querySelectorAll<HTMLElement>(selector)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden") return el;
  }
  return null;
}

/**
 * Recorrido guiado corto: resalta cada parte de la pantalla con una explicación. Se muestra una vez por usuario
 * (el progreso vive en su perfil, así que no se repite en otro dispositivo) y se puede repetir con ?tour=<nombre>.
 */
export function Tour({ name, steps, seen }: { name: string; steps: TourStep[]; seen: boolean }) {
  const params = useSearchParams();
  const forced = params.get("tour") === name;
  const [i, setI] = useState<number | null>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);

  useEffect(() => {
    if (forced || !seen) { const t = setTimeout(() => setI(0), 500); return () => clearTimeout(t); }
  }, [forced, seen]);

  const step = i == null ? null : steps[i];
  const measure = useCallback(() => {
    const el = findVisible(step?.target);
    setRect(el ? el.getBoundingClientRect() : null);
  }, [step]);

  useLayoutEffect(() => {
    if (!step) return;
    const el = findVisible(step.target);
    el?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    const t = setTimeout(measure, 350);
    addEventListener("resize", measure);
    addEventListener("scroll", measure, true);
    return () => { clearTimeout(t); removeEventListener("resize", measure); removeEventListener("scroll", measure, true); };
  }, [step, measure]);

  const close = useCallback(() => {
    setI(null);
    void saveOnboarding({ tours: { [name]: true } });
  }, [name]);

  useEffect(() => {
    if (i == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") setI((x) => (x != null && x < steps.length - 1 ? x + 1 : x));
      if (e.key === "ArrowLeft") setI((x) => (x ? x - 1 : x));
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [i, close, steps.length]);

  if (!step || i == null) return null;
  const pad = 6;
  const last = i === steps.length - 1;
  // Tarjeta debajo del elemento si cabe; si no, arriba. Sin elemento (o en móvil), abajo de la pantalla.
  const below = rect ? rect.bottom + 200 < innerHeight : true;
  const cardStyle: React.CSSProperties = rect && innerWidth >= 640
    ? { position: "fixed", left: Math.min(Math.max(12, rect.left), innerWidth - 372), top: below ? rect.bottom + pad + 10 : undefined, bottom: below ? undefined : innerHeight - rect.top + pad + 10, width: 360 }
    : innerWidth >= 640
      ? { position: "fixed", left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: 400 }
      : { position: "fixed", left: 12, right: 12, bottom: "max(12px, env(safe-area-inset-bottom))" };

  // Portal a <body>: dentro del contenido animado (transform) `fixed` dejaría de ser relativo a la ventana
  return createPortal(
    <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      {rect ? (
        <div aria-hidden className="pointer-events-none fixed rounded-xl ring-2 ring-primary transition-all duration-200 motion-reduce:transition-none"
          style={{ left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2, boxShadow: "0 0 0 9999px rgb(0 0 0 / 0.55)" }} />
      ) : <div aria-hidden className="fixed inset-0 bg-black/55" />}
      <div style={cardStyle} className="rounded-2xl border border-border bg-surface p-4 shadow-lift">
        <div className="flex items-start justify-between gap-3">
          <p className="text-xs font-semibold text-muted">{i + 1} de {steps.length}</p>
          <button type="button" onClick={close} aria-label="Cerrar recorrido" className="-m-2 grid size-9 place-items-center rounded-full text-muted hover:bg-surface-2"><X className="size-4" /></button>
        </div>
        <h2 id="tour-title" className="mt-1 font-display text-lg font-bold">{step.title}</h2>
        <p className="mt-1 text-sm text-muted">{step.body}</p>
        <div className="mt-4 flex items-center justify-between gap-2">
          <button type="button" onClick={close} className="min-h-10 text-sm text-muted hover:text-text">Saltar</button>
          <div className="flex gap-2">
            {i > 0 && <Button type="button" variant="secondary" size="sm" onClick={() => setI(i - 1)}>Anterior</Button>}
            <Button type="button" size="sm" onClick={() => (last ? close() : setI(i + 1))} autoFocus>{last ? "Listo" : "Siguiente"}</Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
