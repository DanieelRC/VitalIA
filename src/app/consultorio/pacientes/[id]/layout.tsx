import { Badge } from "@/components/ui";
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
  { href: "/plan", label: "Plan alimenticio" },
  { href: "/r24h", label: "Recordatorio 24 h" },
  { href: "/comidas", label: "Comidas" },
  { href: "/laboratorios", label: "Laboratorios" },
  { href: "/indicaciones", label: "Suplementos y rutinas" },
  { href: "/anexos", label: "Anexos" },
  { href: "/progreso", label: "Progreso" },
  { href: "/pagos", label: "Pagos" },
];

export default async function PatientLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [p, specialties] = await Promise.all([getPatient(id), getClinicSpecialties()]);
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
        </div>
      </div>
      <Tabs base={`/consultorio/pacientes/${id}`} items={tabs.filter((t) => !t.key || tabVisible(t.key, active)).map(({ href, label }) => ({ href, label }))} />
      {children}
    </>
  );
}
