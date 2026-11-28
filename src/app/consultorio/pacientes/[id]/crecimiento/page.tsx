import Link from "next/link";
import { GrowthChart } from "@/components/growth-chart";
import { Badge, Card, Empty, fmtDate, Table, Td } from "@/components/ui";
import { getPatient } from "@/lib/data";
import { INDICATOR_LABEL, WHO_SOURCE, ageInMonths, curves, interpret, percentile, range, zscore, type Indicator } from "@/lib/nutrition/who";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Crecimiento" };

type Row = { measured_at: string; weight_kg: number | null; height_cm: number | null; circumferences: Record<string, number> | null };
const IND: { key: Indicator; unit: string; value: (r: Row) => number | null }[] = [
  { key: "imc_edad", unit: "kg/m²", value: (r) => (r.weight_kg && r.height_cm ? Number(r.weight_kg) / (Number(r.height_cm) / 100) ** 2 : null) },
  { key: "talla_edad", unit: "cm", value: (r) => (r.height_cm ? Number(r.height_cm) : null) },
  { key: "peso_edad", unit: "kg", value: (r) => (r.weight_kg ? Number(r.weight_kg) : null) },
  { key: "pc_edad", unit: "cm", value: (r) => r.circumferences?.cabeza ?? null },
];
const TONE = { bajo: "danger", normal: "primary", limite: "warn", alto: "danger" } as const;

export default async function Crecimiento({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ indicador?: string }> }) {
  const [{ id }, q] = await Promise.all([params, searchParams]);
  const p = await getPatient(id);
  if (!p.birth_date || !p.sex) return <Empty>Registra sexo y fecha de nacimiento para ver sus curvas de crecimiento.</Empty>;
  const supabase = await createClient();
  const { data } = await supabase.from("anthropometry").select("measured_at, weight_kg, height_cm, circumferences").eq("patient_id", id).order("measured_at");
  const rows = (data ?? []) as Row[];
  const sex = p.sex;
  const ageNow = ageInMonths(p.birth_date);
  const available = IND.filter((i) => ageNow <= range(i.key, sex)[1] + 12);
  const sel = available.find((i) => i.key === q.indicador) ?? available[0];
  if (!sel) return <Empty>Las curvas de la OMS cubren hasta los 19 años.</Empty>;
  const [minX, maxX] = range(sel.key, sex);

  const points = rows.flatMap((r) => {
    const x = ageInMonths(p.birth_date!, new Date(r.measured_at)), y = sel.value(r);
    if (y == null || x < minX || x > maxX) return [];
    return [{ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, z: zscore(sel.key, sex, x, y), date: r.measured_at }];
  });
  // Ventana de la gráfica: ± 2 años alrededor de las mediciones (o de la edad actual)
  const center = points.length ? points.map((pt) => pt.x) : [Math.min(ageNow, maxX)];
  const from = Math.max(minX, Math.floor(Math.min(...center) - 24)), to = Math.min(maxX, Math.ceil(Math.max(...center) + 24));
  const last = points.at(-1);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Indicador">
        {available.map((i) => (
          <Link key={i.key} href={`?indicador=${i.key}`} role="tab" aria-selected={i.key === sel.key}
            className={`min-h-10 rounded-full border px-4 py-2 text-sm font-semibold ${i.key === sel.key ? "border-primary bg-primary-soft text-primary" : "border-border hover:bg-surface-2"}`}>{INDICATOR_LABEL[i.key]}</Link>
        ))}
      </div>
      <Card title={`${INDICATOR_LABEL[sel.key]} · ${sex === "F" ? "niñas" : "niños"}`}
        actions={last?.z != null ? <Badge tone={TONE[interpret(sel.key, last.z, last.x).tone]}>{last.z > 0 ? "+" : ""}{last.z} DE · {interpret(sel.key, last.z, last.x).label}</Badge> : undefined}>
        <GrowthChart curves={curves(sel.key, sex, from, to)} points={points} unit={sel.unit} xLabel="Edad (meses)" />
        <p className="mt-2 text-xs text-muted">Líneas: mediana (verde), ±2 DE (ámbar) y ±3 DE (rojo punteado). {WHO_SOURCE}.</p>
      </Card>
      <Card title="Mediciones">
        {points.length ? (
          <Table head={["Fecha", "Edad", INDICATOR_LABEL[sel.key], "Puntaje Z", "Percentil", "Interpretación"]}>
            {[...points].reverse().map((pt) => {
              const i = pt.z != null ? interpret(sel.key, pt.z, pt.x) : null;
              return (
                <tr key={pt.date + pt.x}>
                  <Td>{fmtDate(pt.date)}</Td><Td>{Math.floor(pt.x / 12)} a {Math.floor(pt.x % 12)} m</Td><Td>{pt.y} {sel.unit}</Td>
                  <Td>{pt.z ?? "—"}</Td><Td>{pt.z != null ? percentile(pt.z) : "—"}</Td><Td>{i ? <Badge tone={TONE[i.tone]}>{i.label}</Badge> : "—"}</Td>
                </tr>
              );
            })}
          </Table>
        ) : <Empty>Sin mediciones para este indicador. <Link href={`/consultorio/pacientes/${id}/antropometria`} className="font-semibold text-primary hover:underline">Capturar medición</Link></Empty>}
      </Card>
    </div>
  );
}
