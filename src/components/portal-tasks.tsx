"use client";

import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { Check, Repeat as RepeatIcon } from "lucide-react";
import { checkHabit, setTaskDone } from "@/lib/actions/tasks";
import { habitStatus, type Repeat } from "@/lib/habits";
import { cn, fmtDate } from "./ui";

export type PortalTask = { id: string; title: string; details: string | null; due_date: string | null; done_at: string | null; repeat?: Repeat | null; checks?: string[] };

/** «Tus pendientes»: tareas que dejó el nutriólogo (una vez) y hábitos (diarios o semanales) con su constancia. */
export function PortalTasks({ tasks, today }: { tasks: PortalTask[]; today: string }) {
  const [, start] = useTransition();
  const [list, patch] = useOptimistic(tasks, (cur, p: { id: string; done: boolean }) =>
    cur.map((t) => {
      if (t.id !== p.id) return t;
      if (!t.repeat) return { ...t, done_at: p.done ? new Date().toISOString() : null };
      const checks = (t.checks ?? []).filter((d) => d !== today);
      return { ...t, checks: p.done ? [...checks, today] : checks };
    }));
  const isDone = (t: PortalTask) => (t.repeat ? habitStatus(t.repeat, t.checks ?? [], today).doneNow : !!t.done_at);
  const pending = list.filter((t) => !isDone(t)).length;

  const toggle = (t: PortalTask, done: boolean) => start(async () => {
    patch({ id: t.id, done });
    await (t.repeat ? checkHabit(t.id, today, done) : setTaskDone(t.id, done));
  });

  return (
    <section aria-labelledby="pendientes" className="rounded-2xl border border-border bg-surface p-4 shadow-soft sm:p-5">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 id="pendientes" className="font-display text-xl font-bold tracking-tight">Tus pendientes</h2>
        <span className="text-sm text-muted">{pending ? `${pending} por hacer` : "¡Todo listo!"}</span>
      </div>
      <ul className="grid gap-2">
        {list.map((t) => {
          const done = isDone(t);
          const habit = t.repeat ? habitStatus(t.repeat, t.checks ?? [], today) : null;
          return (
            <li key={t.id}>
              <label className={cn("flex min-h-11 cursor-pointer items-start gap-3 rounded-xl p-2 transition-colors hover:bg-surface-2", done && !habit && "opacity-70")}>
                <input type="checkbox" className="peer sr-only" checked={done} onChange={(e) => toggle(t, e.target.checked)} />
                <span aria-hidden className={cn("mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border-2 transition-colors peer-focus-visible:ring-4 peer-focus-visible:ring-primary/25",
                  done ? "border-primary bg-primary text-primary-fg" : "border-border")}>
                  {done && <Check className="size-3.5" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block font-medium", done && !habit && "line-through")}>{t.title}</span>
                  {t.details && <span className="block text-sm text-muted">{t.details}</span>}
                  {habit && (
                    <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span className="inline-flex items-center gap-1"><RepeatIcon className="size-3.5" />{t.repeat === "diaria" ? (done ? "Hecho hoy" : "Cada día") : (done ? "Hecho esta semana" : "Cada semana")}</span>
                      <span className="flex gap-1" aria-label={`${habit.count} de ${habit.periods.length} ${t.repeat === "diaria" ? "días" : "semanas"}`}>
                        {habit.periods.map((p) => <span key={p.day} className={cn("size-2 rounded-full", p.done ? "bg-primary" : "bg-border")} />)}
                      </span>
                    </span>
                  )}
                  {!habit && t.due_date && !done && <span className="block text-xs text-muted">Para el {fmtDate(t.due_date, { weekday: "long", day: "numeric", month: "long" })}</span>}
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
