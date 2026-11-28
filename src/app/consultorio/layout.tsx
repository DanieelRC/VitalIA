import { AppShell } from "@/components/shell";
import { requireRole } from "@/lib/supabase/server";
import { getClinicKind } from "@/lib/data";
import { isPlatformAdmin } from "@/lib/admin";
import { PlanBanner } from "@/components/plan-banner";

// Área privada: nunca se indexa
export const metadata = { title: { default: "Consultorio", template: "%s · VitalIA" }, robots: { index: false, follow: false } };

const STUDENT_HIDDEN = ["/consultorio/mensajes", "/consultorio/pagos", "/consultorio/solicitudes", "/consultorio/perfil-publico", "/consultorio/privacidad"];

function StudentBanner({ status }: { status: string | null }) {
  return (
    <div className="mb-4 rounded-2xl border border-[var(--g-cereales)]/50 bg-[var(--g-cereales)]/10 px-4 py-2.5 text-sm">
      <strong>Cuenta de estudiante · solo casos clínicos ficticios.</strong>{" "}
      {status === "pendiente" ? "Estamos verificando tu credencial; mientras, puedes usar todas las herramientas." : status === "rechazada" ? "No pudimos verificar tu credencial: escríbenos para revisarla." : "No captures datos de pacientes reales."}
    </div>
  );
}

const nav = [
  { href: "/consultorio", label: "Inicio", icon: "home" },
  { href: "/consultorio/notificaciones", label: "Notificaciones", icon: "bell", liveCount: true },
  { href: "/consultorio/pacientes", label: "Pacientes", section: "Consulta", icon: "patients" },
  { href: "/consultorio/agenda", label: "Agenda", section: "Consulta", icon: "agenda" },
  { href: "/consultorio/mensajes", label: "Mensajes", section: "Consulta", icon: "messages" },
  { href: "/consultorio/pagos", label: "Pagos", section: "Consulta", icon: "wallet" },
  { href: "/consultorio/solicitudes", label: "Solicitudes", section: "Directorio", icon: "inbox" },
  { href: "/consultorio/perfil-publico", label: "Perfil público", section: "Directorio", icon: "store" },
  { href: "/consultorio/formulas", label: "Calculadora y fórmulas", section: "Herramientas", icon: "calc" },
  { href: "/consultorio/asistente", label: "Asistente IA", section: "Herramientas", icon: "bot" },
  { href: "/consultorio/casos", label: "Casos clínicos", section: "Herramientas", icon: "library" },
  { href: "/consultorio/alimentos", label: "Alimentos", section: "Catálogos", icon: "foods" },
  { href: "/consultorio/equivalentes", label: "Tabla de equivalentes", section: "Catálogos", icon: "equivalents" },
  { href: "/consultorio/recetas", label: "Recetas", section: "Catálogos", icon: "recipes" },
  { href: "/consultorio/suplementos", label: "Suplementos", section: "Catálogos", icon: "supplements" },
  { href: "/consultorio/ejercicios", label: "Ejercicios y rutinas", section: "Catálogos", icon: "exercise" },
  { href: "/consultorio/biblioteca", label: "Material educativo", section: "Anexos", icon: "library" },
  { href: "/consultorio/referencias", label: "Tablas de referencia", section: "Anexos", icon: "reference" },
  { href: "/consultorio/personalizar", label: "Personalizar", section: "Consultorio", icon: "sliders" },
  { href: "/consultorio/ajustes", label: "Ajustes e IA", section: "Consultorio", icon: "settings" },
  { href: "/consultorio/privacidad", label: "Privacidad y ARCO", section: "Consultorio", icon: "shield" },
  { href: "/consultorio/suscripcion", label: "Suscripción", section: "Consultorio", icon: "wallet" },
];

export default async function Layout({ children }: { children: React.ReactNode }) {
  const s = await requireRole("nutriologo");
  const kind = await getClinicKind();
  // Estudiante: sin portal, mensajes, cobros a pacientes ni directorio
  const base = kind.kind === "estudiante" ? nav.filter((n) => !STUDENT_HIDDEN.includes(n.href)) : nav;
  const items = (await isPlatformAdmin(s.userId)) ? [...base, { href: "/admin", label: "Administración", section: "VitalIA", icon: "crown" }] : base;
  return (
    <AppShell nav={items} user={s.fullName ?? s.email} notifications>
      <PlanBanner />
      {kind.kind === "estudiante" && <StudentBanner status={kind.student_status} />}
      {children}
    </AppShell>
  );
}
