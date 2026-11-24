"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { cn } from "./ui";

type Summary = { unread: number; important: number };
const Ctx = createContext<Summary | null>(null);
const EVENT = "vitalia:notificaciones";

/** Consulta los avisos sin leer: al abrir, cada minuto, al volver a la pestaña, al navegar y cuando la página lo pide. */
export function NotificationSummaryProvider({ children }: { children: React.ReactNode }) {
  const [summary, setSummary] = useState<Summary>({ unread: 0, important: 0 });
  const path = usePathname();
  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/notificaciones/resumen", { cache: "no-store" });
      if (r.ok) setSummary(await r.json());
    } catch { /* sin red: se reintenta en el siguiente ciclo */ }
  }, []);
  useEffect(() => { load(); }, [load, path]);
  useEffect(() => {
    const id = setInterval(load, 60_000);
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(EVENT, load);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", onVisible); window.removeEventListener(EVENT, load); };
  }, [load]);
  return <Ctx.Provider value={summary}>{children}</Ctx.Provider>;
}

export const useNotificationSummary = () => useContext(Ctx);

/** La página de notificaciones la monta para que la campana se actualice al marcar como leídas. */
export function RefreshNotificationSummary() {
  useEffect(() => { window.dispatchEvent(new Event(EVENT)); });
  return null;
}

/** Número sobre el ícono o al lado del texto; rojo si hay avisos importantes. */
export function CountBadge({ className }: { className?: string }) {
  const s = useNotificationSummary();
  if (!s?.unread) return null;
  return (
    <span className={cn("tabular grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-bold leading-none",
      s.important ? "bg-[var(--g-aoa)] text-white" : "bg-[var(--g-frutas)] text-[#16300a]", className)}>
      {s.unread > 99 ? "99+" : s.unread}
    </span>
  );
}

/** Campana para la barra superior del teléfono (visible sin abrir el menú). */
export function MobileBell() {
  const s = useNotificationSummary();
  if (!s) return null;
  const label = s.unread ? `Notificaciones: ${s.unread} sin leer` : "Notificaciones";
  return (
    <Link href="/consultorio/notificaciones" aria-label={label} title={label}
      className="relative grid size-9 place-items-center rounded-full bg-field-2 transition-transform duration-200 active:scale-95">
      <Bell className="size-4" />
      <CountBadge className="absolute -right-1.5 -top-1.5" />
    </Link>
  );
}
