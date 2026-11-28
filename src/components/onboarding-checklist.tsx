import Link from "next/link";
import { Check, ChevronRight, HelpCircle } from "lucide-react";
import { createDemoPatient, deleteDemoPatient, saveOnboarding } from "@/lib/actions/onboarding";
import type { Step } from "@/lib/onboarding";
import { ConfirmButton } from "./form";

/** Lista de primeros pasos del nutriólogo; cada paso se marca solo al hacerlo en el sistema. */
export function OnboardingChecklist({ steps, demoId }: { steps: Step[]; demoId: string | null }) {
  const done = steps.filter((s) => s.done).length;
  const pct = Math.round((done / steps.length) * 100);
  return (
    <section data-tour="checklist" className="mt-4 rounded-2xl border border-border bg-surface p-4 shadow-soft sm:p-5" aria-labelledby="primeros-pasos">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="primeros-pasos" className="font-display text-xl font-bold">Primeros pasos</h2>
          <p className="text-sm text-muted">{done} de {steps.length} listos · Te toma unos 10 minutos.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <Link href="/consultorio?tour=inicio" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"><HelpCircle className="size-4" />¿Cómo funciona?</Link>
          <form action={async () => { "use server"; await saveOnboarding({ checklist_hidden: true }); }}>
            <button className="text-muted hover:text-text">Ocultar</button>
          </form>
        </div>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Avance de primeros pasos">
        <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
      <ol className="mt-3 grid gap-1">
        {steps.map((s) => (
          <li key={s.key}>
            <Link href={s.href} className="group flex min-h-12 items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-surface-2">
              <span className={`grid size-6 shrink-0 place-items-center rounded-full border ${s.done ? "border-primary bg-primary text-primary-fg" : "border-border"}`} aria-hidden>{s.done && <Check className="size-3.5" />}</span>
              <span className="min-w-0 flex-1">
                <span className={`block text-sm font-semibold ${s.done ? "text-muted line-through decoration-1" : ""}`}>{s.label}</span>
                {!s.done && <span className="block text-xs text-muted">{s.hint}</span>}
              </span>
              <span className="sr-only">{s.done ? "Hecho" : "Pendiente"}</span>
              <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </li>
        ))}
      </ol>
      <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-surface-2 px-3 py-2.5 text-sm">
        {demoId ? (
          <>
            <Link href={`/consultorio/pacientes/${demoId}`} className="font-semibold text-primary hover:underline">Abrir paciente de ejemplo</Link>
            <form action={deleteDemoPatient}><ConfirmButton message="¿Borrar el paciente de ejemplo y todo lo que le registraste?">Borrar paciente de ejemplo</ConfirmButton></form>
          </>
        ) : (
          <>
            <span className="text-muted">¿Quieres practicar antes con datos ficticios?</span>
            <form action={createDemoPatient}><button className="font-semibold text-primary hover:underline">Crear paciente de ejemplo</button></form>
          </>
        )}
        <span className="text-xs text-muted">No cuenta para el límite de tu plan.</span>
      </div>
    </section>
  );
}
