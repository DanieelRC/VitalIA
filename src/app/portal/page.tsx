import Link from "next/link";
import { ArrowRight, CalendarDays, Camera, ClipboardList, MessageCircle, Repeat, Scale, ShoppingBasket, Sparkles } from "lucide-react";
import { QuickWeight, WelcomeTour } from "@/components/portal-extras";
import { TodayMeals, type TodayMeal } from "@/components/today-meals";
import { recipeImageUrls } from "@/lib/recipe-images";
import { DayLog } from "@/components/day-log";
import { fmtDateTime, LinkButton } from "@/components/ui";
import type { MealPlan } from "@/lib/data";
import { PortalTasks, type PortalTask } from "@/components/portal-tasks";
import { aversionHits, parseAversions } from "@/lib/aversions";
import { createClient, requireRole } from "@/lib/supabase/server";
import { CLINIC_TZ, todayLocal } from "@/lib/time";

export const metadata = { title: "Inicio" };

const WEEKDAY: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

export default async function PortalHome() {
  const s = await requireRole("paciente");
  const supabase = await createClient();
  const pid = s.patientId!;
  const [plan, appt, last, unread, dayLog, checks, me, tasks, habitChecks, pre] = await Promise.all([
    supabase.from("meal_plans").select("name, kcal_target, meals, menu, energy").eq("patient_id", pid).eq("status", "activo").maybeSingle(),
    supabase.from("appointments").select("starts_at, status").eq("patient_id", pid).gte("starts_at", new Date().toISOString()).neq("status", "cancelada").order("starts_at").limit(1).maybeSingle(),
    supabase.from("progress_logs").select("weight_kg, logged_at").eq("patient_id", pid).not("weight_kg", "is", null).order("logged_at", { ascending: false }).order("created_at", { ascending: false }).limit(2),
    supabase.from("messages").select("id", { count: "exact", head: true }).eq("patient_id", pid).is("read_at", null).neq("sender_id", s.userId),
    supabase.from("daily_logs").select("water_glasses, satiety, digestion, energy, bristol").eq("patient_id", pid).eq("day", todayLocal()).maybeSingle(),
    supabase.from("meal_checks").select("meal, done, recipe_id").eq("patient_id", pid).eq("day", todayLocal()),
    supabase.from("my_patient").select("allergies, food_aversions").maybeSingle(),
    // Pendientes y las tareas hechas en la última semana
    supabase.from("patient_tasks").select("id, title, details, due_date, done_at, repeat").eq("patient_id", pid)
      .or(`done_at.is.null,done_at.gte.${new Date(Date.now() - 7 * 864e5).toISOString()}`)
      .order("due_date", { nullsFirst: false }).order("created_at"),
    // Constancia de hábitos: marcas de las últimas 7 semanas
    supabase.from("task_checks").select("task_id, day").eq("patient_id", pid).gte("day", new Date(Date.now() - 49 * 864e5).toISOString().slice(0, 10)),
    supabase.from("preconsult_forms").select("id").eq("patient_id", pid).gte("created_at", new Date(Date.now() - 10 * 864e5).toISOString()).limit(1).maybeSingle(),
  ]);
  const checksByTask = new Map<string, string[]>();
  for (const c of habitChecks.data ?? []) checksByTask.set(c.task_id, [...(checksByTask.get(c.task_id) ?? []), c.day]);
  const portalTasks = (tasks.data ?? []).map((t) => ({ ...t, checks: checksByTask.get(t.id) ?? [] })) as PortalTask[];

  const now = new Date();
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: CLINIC_TZ, hour: "numeric", hourCycle: "h23" }).format(now));
  const greeting = hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches";
  const today = new Intl.DateTimeFormat("es-MX", { timeZone: CLINIC_TZ, weekday: "long", day: "numeric", month: "long" }).format(now);
  const dow = WEEKDAY[new Intl.DateTimeFormat("en-US", { timeZone: CLINIC_TZ, weekday: "short" }).format(now)];

  const p = plan.data as Pick<MealPlan, "name" | "kcal_target" | "meals" | "menu" | "energy"> | null;
  // Meta de agua que prescribió el nutriólogo en el plan (ml/día); sin plan, 2 L de referencia
  const waterMl = Number((p?.energy as { agua_ml?: number } | undefined)?.agua_ml) || 2000;
  const todayMenu = (p?.menu ?? []).filter((m) => m.day === dow);
  // Recetas disponibles: sirven para el platillo de hoy y para ofrecer cambios parecidos
  type R = { id: string; name: string; meal_time: string; kcal: number | null; equivalents: Record<string, number>; image_path: string | null; ingredients: { name: string }[] | null };
  const { data: recData } = p ? await supabase.from("recipes").select("id, name, meal_time, kcal, equivalents, image_path, ingredients") : { data: [] };
  const recipes = (recData ?? []) as R[];
  const byId = new Map(recipes.map((r) => [r.id, r]));
  // Los cambios sugeridos nunca incluyen recetas con ingredientes a los que el paciente es alérgico
  const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const allergens = ((me.data?.allergies ?? []) as string[]).map((a) => plain(a).trim().replace(/s$/, "")).filter((a) => a.length >= 3);
  const avoid = parseAversions(me.data?.food_aversions).filter((a) => a.mode === "evitar");
  const safe = (r: R) => !allergens.some((a) => plain(`${r.name} ${(r.ingredients ?? []).map((i) => i.name).join(" ")}`).includes(a)) && !aversionHits(r, avoid).length;
  const timeOf = (name: string) => (/desayun/i.test(name) ? "desayuno" : /colaci|snack|merienda|refrigerio/i.test(name) ? "colacion" : /cena/i.test(name) ? "cena" : "comida");
  const checkOf = new Map((checks.data ?? []).map((c) => [c.meal as number, c]));
  const draft = (p?.meals ?? []).map((m, i) => {
    const planned = todayMenu.find((x) => x.meal === i);
    const check = checkOf.get(i);
    const swapped = check?.recipe_id ? byId.get(check.recipe_id) : undefined;
    const rec = swapped ?? (planned?.recipe_id ? byId.get(planned.recipe_id) : undefined);
    const mealTime = rec?.meal_time ?? timeOf(m.name);
    const goal = rec?.kcal ?? ((p?.kcal_target ?? 0) * m.kcal_pct) / 100;
    const options = recipes.filter((r) => r.meal_time === mealTime && r.id !== rec?.id && safe(r) && r.kcal != null && goal > 0 && Math.abs(Number(r.kcal) - goal) / goal <= 0.3)
      .sort((x, y) => Math.abs(Number(x.kcal) - goal) - Math.abs(Number(y.kcal) - goal)).slice(0, 4);
    return { m, i, planned, check, rec, swapped: !!swapped, mealTime, options };
  });
  const covers = await recipeImageUrls(supabase, [...new Map(draft.flatMap((d) => [d.rec, ...d.options]).filter((r): r is R => !!r).map((r) => [r.id, r])).values()]);
  const todayMeals: TodayMeal[] = draft.map((d) => ({
    index: d.i, name: d.m.name, equivalents: d.m.equivalents, done: !!d.check?.done,
    dish: d.rec ? { recipeId: d.rec.id, name: d.rec.name, cover: covers[d.rec.id] ?? null, mealTime: d.rec.meal_time, equivalents: d.rec.equivalents, swapped: d.swapped }
      : d.planned?.text ? { recipeId: null, name: d.planned.text, cover: null, mealTime: d.mealTime, equivalents: null, swapped: false } : null,
    options: d.options.map((o) => ({ id: o.id, name: o.name, kcal: o.kcal == null ? null : Number(o.kcal), cover: covers[o.id] ?? null, mealTime: o.meal_time, equivalents: o.equivalents })),
  }));

  const w = last.data ?? [];
  const diff = w.length === 2 ? Math.round((Number(w[0].weight_kg) - Number(w[1].weight_kg)) * 10) / 10 : null;

  return (
    <div className="grid gap-6">
      <header>
        <h1 className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl">{greeting}{s.fullName ? `, ${s.fullName.split(" ")[0]}` : ""}</h1>
        <p className="mt-2 text-muted first-letter:uppercase">{today}</p>
      </header>

      <WelcomeTour />
      {p ? (
        <TodayMeals meals={todayMeals} planName={p.name} kcal={p.kcal_target} />
      ) : (
        <section className="rounded-3xl bg-field p-7 text-field-fg shadow-lift">
          <h2 className="font-display text-2xl font-bold tracking-tight">Tu plan está en camino</h2>
          <p className="mt-2 max-w-prose text-sm text-field-muted">Tu nutriólogo todavía no publica tu plan de alimentación. Mientras tanto puedes agendar tu cita y contarle qué comiste ayer; eso le ayuda a prepararlo.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <LinkButton href="/portal/citas" variant="primary">Agendar cita</LinkButton>
            <LinkButton href="/portal/r24h" variant="ghost" className="text-field-fg hover:bg-field-2">Llenar recordatorio</LinkButton>
          </div>
        </section>
      )}

      {portalTasks.length > 0 && <PortalTasks tasks={portalTasks} today={todayLocal()} />}

      <DayLog waterMl={waterMl} prescribed={!!(p?.energy as { agua_ml?: number } | undefined)?.agua_ml} initial={dayLog.data ?? { water_glasses: 0, satiety: null, digestion: null, energy: null }} />
      <QuickWeight last={w[0]?.weight_kg ? Number(w[0].weight_kg) : null} />

      <section aria-label="Seguimiento" className="grid gap-3 sm:grid-cols-3">
        <StatusLink href="/portal/citas" icon={<CalendarDays className="size-5" />} label="Próxima cita"
          value={appt.data ? fmtDateTime(appt.data.starts_at) : "Sin cita agendada"} hint={appt.data ? appt.data.status : "Agenda cuando quieras"} />
        <StatusLink href="/portal/progreso" icon={<Scale className="size-5" />} label="Último peso"
          value={w[0]?.weight_kg ? `${w[0].weight_kg} kg` : "Aún sin registros"}
          hint={diff === null ? "Registra tu peso cada semana" : diff === 0 ? "Igual que el registro anterior" : `${diff > 0 ? "+" : ""}${diff} kg desde el registro anterior`} />
        <StatusLink href="/portal/mensajes" icon={<MessageCircle className="size-5" />} label="Mensajes"
          value={unread.count ? `${unread.count} sin leer` : "Al día"} hint="Escríbele a tu nutriólogo" highlight={!!unread.count} />
      </section>

      <section aria-label="Acciones" className="grid gap-3 sm:grid-cols-2">
        {appt.data && appt.data.status !== "completada" && !pre.data && new Date(appt.data.starts_at).getTime() - Date.now() < 10 * 864e5 && (
          <ActionRow href="/portal/citas#antes" icon={<ClipboardList className="size-5" />} title="Antes de tu cita" text="Cuéntale a tu nutriólogo cómo te fue. Toma un minuto." />
        )}
        <ActionRow href="/portal/comidas" icon={<Camera className="size-5" />} title="Foto de tu comida" text="Súbela y tu nutriólogo te deja comentarios." />
        <ActionRow href="/portal/super" icon={<ShoppingBasket className="size-5" />} title="Lista del súper" text="Los ingredientes de tu menú de la semana, ya sumados." />
        <ActionRow href="/portal/intercambios" icon={<Repeat className="size-5" />} title="Intercambios" text="Cambia un alimento por otro del mismo grupo." />
        <ActionRow href="/portal/r24h" icon={<ClipboardList className="size-5" />} title="¿Qué comiste ayer?" text="Llena tu recordatorio de 24 horas antes de tu cita." />
        <ActionRow href="/portal/asistente" icon={<Sparkles className="size-5" />} title="Pregúntale a Vita" text="Dudas sobre tu plan, intercambios o cómo vas." />
      </section>
    </div>
  );
}

function StatusLink({ href, icon, label, value, hint, highlight }: { href: string; icon: React.ReactNode; label: string; value: string; hint?: string; highlight?: boolean }) {
  return (
    <Link href={href} className="group rounded-2xl border border-border bg-surface p-4 shadow-soft transition-[box-shadow,transform,border-color] duration-300 ease-out-expo hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lift">
      <p className="flex items-center gap-2 text-sm text-muted"><span className={highlight ? "text-primary" : ""}>{icon}</span>{label}</p>
      <p className="mt-2 font-display text-xl font-bold tracking-tight">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted first-letter:uppercase">{hint}</p>}
    </Link>
  );
}

function ActionRow({ href, icon, title, text }: { href: string; icon: React.ReactNode; title: string; text: string }) {
  return (
    <Link href={href} className="group flex items-center gap-4 rounded-2xl border border-border bg-surface p-4 shadow-soft transition-[box-shadow,transform,border-color] duration-300 ease-out-expo hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lift">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary-soft text-primary">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-muted">{text}</span>
      </span>
      <ArrowRight className="size-4 text-muted transition-transform duration-300 ease-out-expo group-hover:translate-x-1 group-hover:text-primary" />
    </Link>
  );
}
