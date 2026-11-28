// Tipos y textos del centro de notificaciones del nutriólogo (las crea la base de datos; ver migración staff_notifications).

export type NotificationKind =
  | "alarma" | "mensaje" | "cita" | "cita_cancelada" | "foto" | "archivo" | "r24h" | "tarea" | "arco" | "activacion" | "pago" | "ia" | "preconsulta";
export type NotificationPriority = "urgente" | "alta" | "normal";

export type StaffNotification = {
  id: string; patient_id: string | null; kind: NotificationKind; priority: NotificationPriority;
  title: string; body: string | null; url: string | null; count: number; updated_at: string; read_at: string | null;
};

export const KIND_LABEL: Record<NotificationKind, string> = {
  alarma: "Alarma", mensaje: "Mensaje", cita: "Cita", cita_cancelada: "Cita cancelada", foto: "Foto de comida", archivo: "Archivo",
  r24h: "Recordatorio 24 h", tarea: "Tarea", arco: "Solicitud ARCO", activacion: "Portal activado", pago: "Suscripción", ia: "Asistente IA", preconsulta: "Cuestionario previo",
};

export const FILTERS = [
  { key: "sin-leer", label: "Sin leer" },
  { key: "urgentes", label: "Importantes" },
  { key: "todas", label: "Todas" },
] as const;
export type FilterKey = (typeof FILTERS)[number]["key"];

/** Solo se redirige a rutas del consultorio (nunca a otro sitio). */
export const safeUrl = (url: string | null | undefined) => (url && /^\/consultorio(\/|$)/.test(url) && !url.startsWith("//") ? url : "/consultorio/notificaciones");

/** «Hoy», «Ayer» o la fecha, en la zona del consultorio. */
export function dayLabel(iso: string, now = new Date(), tz = "America/Mexico_City") {
  const key = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(d);
  const d = new Date(iso);
  if (key(d) === key(now)) return "Hoy";
  if (key(d) === key(new Date(now.getTime() - 864e5))) return "Ayer";
  return new Intl.DateTimeFormat("es-MX", { timeZone: tz, weekday: "long", day: "numeric", month: "long" }).format(d);
}
