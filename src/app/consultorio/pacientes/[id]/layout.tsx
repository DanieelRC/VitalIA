import { Suspense } from "react";
import { Badge } from "@/components/ui";
import { Tour, type TourStep } from "@/components/tour";
import { getOnboarding } from "@/lib/onboarding";
import { Tabs } from "@/components/tabs";
import { getClinicSpecialties, getPatient } from "@/lib/data";
import { activeSpecialties, tabVisible } from "@/lib/specialties";
import { ageFromBirthDate } from "@/lib/nutrition";

const tabs: { href: string; label: string; key?: string }[] = [
  { href: "", label: "Resumen" },
  { href: "/copiloto", label: "Copiloto" },
  { href: "/preconsulta", label: "Pre-consulta" },
  { href: "/expediente", label: "Expediente SOAP" },
  { href: "/antropometria", label: "Antropometría" },
  { href: "/evaluacion", label: "Evaluación completa" },
  { href: "/soporte", label: "Soporte nutricional", key: "soporte" },
  { href: "/crecimiento", label: "Crecimiento", key: "crecimiento" },
  { href: "/plan", label: "Plan alimenticio" },
  { href: "/r24h", label: "Recordatorio 24 h" },
  { href: "/comidas", label: "Comidas" },
  { href: "/laboratorios", label: "Laboratorios" },
  { href: "/indicaciones", label: "Suplementos y rutinas" },
  { href: "/anexos", label: "Anexos" },
  { href: "/progreso", label: "Progreso" },
  { href: "/pagos", label: "Pagos" },
];

const TOUR: TourStep[] = [
  { target: '[data-tour="tabs"]', title: "El expediente", body: "Todo lo del paciente está en estas pestañas; en el teléfono deslízalas a los lados." },
  { target: 'a[href$="/antropometria"]', title: "Antropometría", body: "Captura las medidas de tu especialidad (con tomas repetidas ISAK si eres deportivo). Se evalúan al guardar." },
  { target: 'a[href$="/evaluacion"]', title: "Evaluación completa", body: "Todas las fórmulas que se pueden calcular con el expediente, con su procedimiento e interpretación." },
  { target: 'a[href$="/plan"]', title: "Plan alimenticio", body: "Requerimientos, macros, equivalentes por tiempo de comida y menú. El paciente lo ve en su portal." },
  { target: 'a[href$="/copiloto"]', title: "Copiloto", body: "Resumen inteligente del paciente: alertas, apego y sugerencias antes de la consulta." },
];

export default async function PatientLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [p, specialties, onboarding] = await Promise.all([getPatient(id), getClinicSpecialties(), getOnboarding()]);
  const active = activeSpecialties(specialties, p.eval_profile);
  return (
    <>
      <div className="mb-4">
        <h1 className="font-display text-3xl font-extrabold tracking-tight">{p.full_name}</h1>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
          {p.birth_date && <span>{ageFromBirthDate(p.birth_date)} años</span>}
          {p.sex && <span>· {p.sex === "F" ? "Femenino" : "Masculino"}</span>}
          {p.goal && <span>· {p.goal}</span>}
          {p.pathologies.map((x) => <Badge key={x} tone="info">{x}</Badge>)}
          {p.allergies.map((x) => <Badge key={x} tone="danger">Alergia: {x}</Badge>)}
          {!p.active && <Badge tone="warn">Inactivo</Badge>}
          {(p.is_demo || p.is_case) && <Badge tone="warn">{p.is_case ? "Caso clínico ficticio" : "Datos ficticios · no se puede invitar"}</Badge>}
        </div>
      </div>
      <div data-tour="tabs"><Tabs base={`/consultorio/pacientes/${id}`} items={tabs.filter((t) => !t.key || (tabVisible(t.key, active) && (t.key !== "crecimiento" || (p.birth_date != null && ageFromBirthDate(p.birth_date) < 19)))).map(({ href, label }) => ({ href, label }))} /></div>
      <Suspense><Tour name="expediente" steps={TOUR} seen={!!onboarding.tours?.expediente} /></Suspense>
      {children}
    </>
  );
}
