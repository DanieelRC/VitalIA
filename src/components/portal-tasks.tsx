"use client";

import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { Check } from "lucide-react";
import { setTaskDone } from "@/lib/actions/tasks";
import { cn, fmtDate } from "./ui";

export type PortalTask = { id: string; title: string; details: string | null; due_date: string | null; done_at: string | null };

/** «Tus pendientes»: tareas que dejó el nutriólogo; el paciente las marca como hechas. */
export function PortalTasks({ tasks }: { tasks: PortalTask[] }) {
  const [, start] = useTransition();
  const [list, setOptimistic] = useOptimistic(tasks, (cur, { id, done }: { id: string; done: boolean }) =>
    cur.map((t) => (t.id === id ? { ...t, done_at: done ? new Date().toISOString() : null } : t)));
  const pending = list.filter((t) => !t.done_at).length;

  const toggle = (id: string, done: boolean) => start(async () => { setOptimistic({ id, done }); await setTaskDone(id, done); });

  return (
    <section aria-labelledby="pendientes" className="rounded-2xl border border-border bg-surface p-4 shadow-soft sm:p-5">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 id="pendientes" className="font-display text-xl font-bold tracking-tight">Tus pendientes</h2>
        <span className="text-sm text-muted">{pending ? `${pending} por hacer` : "¡Todo listo!"}</span>
      </div>
      <ul className="grid gap-2">
        {list.map((t) => {
          const done = !!t.done_at;
          return (
            <li key={t.id}>
              <label className={cn("flex cursor-pointer items-start gap-3 rounded-xl p-2 transition-colors hover:bg-surface-2", done && "opacity-70")}>
                <input type="checkbox" className="peer sr-only" checked={done} onChange={(e) => toggle(t.id, e.target.checked)} />
                <span aria-hidden className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors peer-focus-visible:ring-4 peer-focus-visible:ring-primary/25",
                  done ? "border-primary bg-primary text-primary-fg" : "border-border")}>
                  {done && <Check className="size-3.5" />}
                </span>
                <span className="min-w-0">
                  <span className={cn("block font-medium", done && "line-through")}>{t.title}</span>
                  {t.details && <span className="block text-sm text-muted">{t.details}</span>}
                  {t.due_date && !done && <span className="block text-xs text-muted">Para el {fmtDate(t.due_date, { weekday: "long", day: "numeric", month: "long" })}</span>}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs text-muted">
        ¿Tienes que mandar algo? Hazlo por <Link href="/portal/mensajes" className="font-semibold text-primary hover:underline">Mensajes</Link> o súbelo en <Link href="/portal/archivos" className="font-semibold text-primary hover:underline">Archivos</Link>.
      </p>
    </section>
  );
}
