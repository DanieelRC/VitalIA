import Link from "next/link";
import {
  AlertTriangle, Bell, Bot, CalendarClock, CalendarX, Camera, CheckCircle2, ClipboardList, CreditCard, FileUp, MessageCircle, ShieldCheck, UserCheck, type LucideIcon,
} from "lucide-react";
import { Badge, Button, Empty, PageHeader, cn } from "@/components/ui";
import { RefreshNotificationSummary } from "@/components/notification-summary";
import { createClient } from "@/lib/supabase/server";
import { dayLabel, FILTERS, KIND_LABEL, type FilterKey, type NotificationKind, type StaffNotification } from "@/lib/notifications";
import { markAllRead, setRead } from "./actions";

export const metadata = { title: "Notificaciones" };

const ICON: Record<NotificationKind, LucideIcon> = {
  alarma: AlertTriangle, mensaje: MessageCircle, cita: CalendarClock, cita_cancelada: CalendarX, foto: Camera, archivo: FileUp,
  r24h: ClipboardList, tarea: CheckCircle2, arco: ShieldCheck, activacion: UserCheck, pago: CreditCard, ia: Bot, preconsulta: ClipboardList,
};
const time = (iso: string) => new Intl.DateTimeFormat("es-MX", { timeZone: "America/Mexico_City", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

export default async function Notifications({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const { ver } = await searchParams;
  const filter: FilterKey = FILTERS.some((f) => f.key === ver) ? (ver as FilterKey) : "sin-leer";
  const supabase = await createClient();
  let q = supabase.from("staff_notifications").select("id, patient_id, kind, priority, title, body, url, count, updated_at, read_at")
    .order("updated_at", { ascending: false }).limit(150);
  if (filter === "sin-leer") q = q.is("read_at", null);
  if (filter === "urgentes") q = q.in("priority", ["urgente", "alta"]);
  const [{ data }, { count: unread }] = await Promise.all([
    q,
    supabase.from("staff_notifications").select("id", { count: "exact", head: true }).is("read_at", null),
  ]);
  const rows = (data ?? []) as StaffNotification[];

  // Agrupadas por día
  const groups: { day: string; items: StaffNotification[] }[] = [];
  for (const n of rows) {
    const day = dayLabel(n.updated_at);
    const g = groups.at(-1);
    if (g?.day === day) g.items.push(n); else groups.push({ day, items: [n] });
  }

  return (
    <>
      <RefreshNotificationSummary />
      <PageHeader title="Notificaciones" subtitle="Todo lo que hacen tus pacientes en su portal, para que nada se te pase."
        actions={unread ? <form action={markAllRead}><Button size="sm" variant="secondary">Marcar todas como leídas</Button></form> : undefined} />

      <nav aria-label="Filtro" className="mb-4 flex gap-1.5 overflow-x-auto pb-1">
        {FILTERS.map((f) => (
          <Link key={f.key} href={`/consultorio/notificaciones?ver=${f.key}`} aria-current={filter === f.key ? "page" : undefined}
            className={cn("shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors",
              filter === f.key ? "bg-field text-field-fg" : "bg-surface-2 text-muted hover:text-text")}>
            {f.label}{f.key === "sin-leer" && unread ? ` (${unread})` : ""}
          </Link>
        ))}
      </nav>

      {groups.length ? (
        <div className="grid gap-5">
          {groups.map((g) => (
            <section key={g.day} aria-label={g.day}>
              <h2 className="mb-2 text-sm font-semibold text-muted first-letter:uppercase">{g.day}</h2>
              <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface shadow-soft">
                {g.items.map((n) => {
                  const Icon = ICON[n.kind] ?? Bell;
                  const unreadRow = !n.read_at;
                  return (
                    <li key={n.id} className={cn("flex items-start gap-3 p-3 sm:p-4", unreadRow && "bg-primary-soft/40")}>
                      <span className={cn("mt-0.5 grid size-10 shrink-0 place-items-center rounded-full",
                        n.priority === "urgente" ? "bg-danger-soft text-danger" : n.priority === "alta" ? "bg-warn-soft text-warn" : "bg-surface-2 text-muted")}>
                        <Icon className="size-5" aria-hidden />
                      </span>
                      {/* <a> y no <Link>: abrir marca como leído y no debe precargarse */}
                      <a href={`/consultorio/notificaciones/abrir/${n.id}`} className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className={cn("break-words", unreadRow ? "font-semibold" : "font-medium text-muted")}>{n.title}</span>
                          {n.count > 1 && <Badge tone="info">×{n.count}</Badge>}
                          {n.priority === "urgente" && <Badge tone="danger">Urgente</Badge>}
                        </span>
                        {n.body && <span className="mt-0.5 block break-words text-sm text-muted line-clamp-2">{n.body}</span>}
                        <span className="mt-1 block text-xs text-muted">{KIND_LABEL[n.kind]} · {time(n.updated_at)}</span>
                      </a>
                      <form action={setRead.bind(null, n.id, unreadRow)} className="shrink-0">
                        <button className="rounded-full p-2 text-xs text-muted transition-colors hover:bg-surface-2 hover:text-text"
                          aria-label={unreadRow ? `Marcar como leída: ${n.title}` : `Marcar como no leída: ${n.title}`} title={unreadRow ? "Marcar como leída" : "Marcar como no leída"}>
                          <span aria-hidden className={cn("block size-2.5 rounded-full", unreadRow ? "bg-primary" : "border border-muted")} />
                        </button>
                      </form>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <Empty>{filter === "sin-leer" ? "Estás al día: no hay notificaciones sin leer." : "Aún no hay notificaciones."}</Empty>
      )}
    </>
  );
}
