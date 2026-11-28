import Link from "next/link";
import { Badge, Card, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/form";
import { cloneCase } from "@/lib/actions/onboarding";
import { CASES } from "@/lib/cases";
import { getClinicKind } from "@/lib/data";
import { createClient, requireRole } from "@/lib/supabase/server";

export const metadata = { title: "Casos clínicos" };

const LEVEL_TONE = { básico: "primary", intermedio: "info", avanzado: "warn" } as const;

export default async function Cases() {
  await requireRole("nutriologo");
  const supabase = await createClient();
  const [kind, { data: mine }] = await Promise.all([
    getClinicKind(),
    supabase.from("patients").select("id, full_name, created_at").or("is_case.eq.true,is_demo.eq.true").order("created_at", { ascending: false }).limit(50),
  ]);
  const student = kind.kind === "estudiante";
  return (
    <>
      <PageHeader title="Casos clínicos" subtitle={student
        ? "Practica con casos ficticios: se abren como expedientes completos con historia, mediciones, laboratorios y una consigna. Resuélvelos con las fórmulas, el plan y el asistente."
        : "Casos ficticios para practicar o capacitar a tu equipo. No cuentan para el límite de tu plan."} />
      <div className="grid gap-3 md:grid-cols-2">
        {CASES.map((c) => (
          <Card key={c.key}>
            <div className="flex flex-wrap items-center gap-2"><h2 className="font-display text-lg font-bold">{c.title}</h2><Badge tone={LEVEL_TONE[c.level]}>{c.level}</Badge><Badge>{c.specialty}</Badge></div>
            <p className="mt-1 text-sm text-muted">{c.summary}</p>
            <p className="mt-2 text-sm"><span className="font-semibold">Consigna:</span> {c.task}</p>
            <form action={cloneCase.bind(null, c.key)} className="mt-3"><SubmitButton size="sm" pendingText="Abriendo…">Abrir este caso</SubmitButton></form>
          </Card>
        ))}
      </div>
      {mine && mine.length > 0 && (
        <Card title="Tus casos abiertos" className="mt-4">
          <ul className="grid gap-1 text-sm">
            {mine.map((p) => <li key={p.id}><Link href={`/consultorio/pacientes/${p.id}`} className="font-semibold text-primary hover:underline">{p.full_name}</Link></li>)}
          </ul>
        </Card>
      )}
    </>
  );
}
