import { ActionForm, ConfirmButton, SubmitButton } from "@/components/form";
import { Badge, Button, Card, Empty, Field, fmtDate, Input, Select, Textarea } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { habitStatus, type Repeat } from "@/lib/habits";
import { todayLocal } from "@/lib/time";
import { addTask, assignRoutine, assignSupplement, deleteTask, toggleAssignment } from "./actions";

export default async function Indicaciones({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [sups, routines, ps, pr, tasks, habitChecks] = await Promise.all([
    supabase.from("supplements").select("id, name, typical_dose").order("name"),
    supabase.from("routines").select("id, name, type, level").order("name"),
    supabase.from("patient_supplements").select("*, supplements(name, contraindications)").eq("patient_id", id).order("created_at", { ascending: false }),
    supabase.from("patient_routines").select("*, routines(name, type, level)").eq("patient_id", id).order("created_at", { ascending: false }),
    supabase.from("patient_tasks").select("id, title, details, due_date, done_at, repeat").eq("patient_id", id).order("done_at", { nullsFirst: true }).order("created_at", { ascending: false }),
    supabase.from("task_checks").select("task_id, day").eq("patient_id", id).gte("day", new Date(Date.now() - 98 * 864e5).toISOString().slice(0, 10)),
  ]);
  const today = todayLocal();
  const checksByTask = new Map<string, string[]>();
  for (const c of habitChecks.data ?? []) checksByTask.set(c.task_id, [...(checksByTask.get(c.task_id) ?? []), c.day]);

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card title="Suplementación">
        <ActionForm action={assignSupplement.bind(null, id)} resetOnOk className="mb-4 grid gap-2">
          <Field label="Suplemento">
            <Select name="supplement_id" required defaultValue="">
              <option value="" disabled>Selecciona…</option>
              {sups.data?.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.typical_dose}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Dosis"><Input name="dose" /></Field>
            <Field label="Horario"><Input name="schedule" placeholder="Con el desayuno" /></Field>
          </div>
          <Field label="Indicaciones"><Input name="notes" /></Field>
          <div><SubmitButton size="sm">Indicar</SubmitButton></div>
        </ActionForm>
        {ps.data?.length ? (
          <ul className="divide-y divide-border text-sm">
            {ps.data.map((a) => (
              <li key={a.id} className="flex items-start justify-between gap-2 py-2">
                <div>
                  <p className="font-medium">{a.supplements?.name} {!a.active && <Badge>Suspendido</Badge>}</p>
                  <p className="text-muted">{[a.dose, a.schedule, a.notes].filter(Boolean).join(" · ")}</p>
                  {a.supplements?.contraindications && <p className="text-xs text-warn">Contraindicaciones: {a.supplements.contraindications}</p>}
                </div>
                <form action={async () => { "use server"; await toggleAssignment(id, "patient_supplements", a.id, !a.active); }}>
                  <Button size="sm" variant="ghost">{a.active ? "Suspender" : "Reactivar"}</Button>
                </form>
              </li>
            ))}
          </ul>
        ) : <Empty>Sin suplementos indicados.</Empty>}
      </Card>

      <Card title="Actividad física y rutinas">
        <ActionForm action={assignRoutine.bind(null, id)} resetOnOk className="mb-4 grid gap-2">
          <Field label="Rutina del catálogo (opcional)">
            <Select name="routine_id" defaultValue="">
              <option value="">Sin rutina · solo indicación</option>
              {routines.data?.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.type} · {x.level}</option>)}
            </Select>
          </Field>
          <Field label="Actividad física indicada" hint="Si no eliges rutina, describe aquí la actividad">
            <Input name="activity" placeholder="Ej. Entrenamiento de fuerza" maxLength={1000} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Frecuencia"><Input name="frequency" placeholder="Lunes a viernes, un día de descanso" /></Field>
            <Field label="Indicaciones"><Input name="notes" /></Field>
          </div>
          <div><SubmitButton size="sm">Indicar</SubmitButton></div>
        </ActionForm>
        {pr.data?.length ? (
          <ul className="divide-y divide-border text-sm">
            {pr.data.map((a) => (
              <li key={a.id} className="flex items-start justify-between gap-2 py-2">
                <div>
                  <p className="font-medium">{a.routines?.name ?? a.activity ?? "Actividad física"} {!a.active && <Badge>Suspendida</Badge>}</p>
                  <p className="text-muted">{[a.routines?.type, a.routines ? a.activity : null, a.frequency, a.notes].filter(Boolean).join(" · ")}</p>
                </div>
                <form action={async () => { "use server"; await toggleAssignment(id, "patient_routines", a.id, !a.active); }}>
                  <Button size="sm" variant="ghost">{a.active ? "Suspender" : "Reactivar"}</Button>
                </form>
              </li>
            ))}
          </ul>
        ) : <Empty>Sin actividad física indicada.</Empty>}
      </Card>

      <Card title="Tareas para el paciente" className="xl:col-span-2">
        <ActionForm action={addTask.bind(null, id)} resetOnOk className="mb-4 grid gap-2 sm:grid-cols-[1fr_1fr_9rem_9rem_auto] sm:items-end">
          <Field label="Tarea"><Input name="title" required minLength={2} maxLength={200} placeholder="Enviar su rutina de ejercicio" /></Field>
          <Field label="Detalle (opcional)"><Textarea name="details" rows={1} maxLength={2000} placeholder="Especificar peso, cardio y tipo de ejercicio" /></Field>
          <Field label="Repetición"><Select name="repeat" defaultValue=""><option value="">Una vez</option><option value="diaria">Hábito diario</option><option value="semanal">Hábito semanal</option></Select></Field>
          <Field label="Para cuándo"><Input name="due_date" type="date" /></Field>
          <div><SubmitButton size="sm">Agregar</SubmitButton></div>
        </ActionForm>
        {tasks.data?.length ? (
          <ul className="divide-y divide-border text-sm">
            {tasks.data.map((t) => (
              <li key={t.id} className="flex items-start justify-between gap-2 py-2">
                <div>
                  <p className={t.done_at ? "font-medium text-muted line-through" : "font-medium"}>{t.title}</p>
                  {t.details && <p className="text-muted">{t.details}</p>}
                  {t.repeat ? (() => {
                    const h = habitStatus(t.repeat as Repeat, checksByTask.get(t.id) ?? [], today, t.repeat === "diaria" ? 14 : 8);
                    return (
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                        <Badge tone="info">{t.repeat === "diaria" ? "Hábito diario" : "Hábito semanal"}</Badge>
                        <span className="flex gap-1" aria-hidden>{h.periods.map((p) => <span key={p.day} title={p.day} className={p.done ? "size-2.5 rounded-full bg-primary" : "size-2.5 rounded-full bg-border"} />)}</span>
                        <span className="text-muted">{h.count} de {h.periods.length} {t.repeat === "diaria" ? "días" : "semanas"}</span>
                      </div>
                    );
                  })() : (
                    <p className="mt-0.5 text-xs">
                      {t.done_at ? <Badge tone="primary">Hecha {fmtDate(t.done_at)}</Badge> : <Badge tone="warn">Pendiente</Badge>}
                      {t.due_date && <span className="ml-2 text-muted">Para el {fmtDate(t.due_date)}</span>}
                    </p>
                  )}
                </div>
                <form action={async () => { "use server"; await deleteTask(id, t.id); }}><ConfirmButton message="¿Eliminar esta tarea?">Eliminar</ConfirmButton></form>
              </li>
            ))}
          </ul>
        ) : <Empty>Sin tareas. El paciente las verá en su portal y podrá marcarlas como hechas.</Empty>}
      </Card>
    </div>
  );
}
