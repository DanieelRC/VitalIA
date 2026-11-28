"use client";
import { CartesianGrid, ComposedChart, Line, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from "recharts";

/** Curvas de la OMS (−3, −2, 0, +2, +3 DE) con las mediciones del paciente encima. */
export function GrowthChart({ curves, points, unit, xLabel }: {
  curves: Record<string, number>[]; points: { x: number; y: number; z: number | null; date: string }[]; unit: string; xLabel: string;
}) {
  const line = (key: string, color: string, dash?: string) => (
    <Line key={key} data={curves} dataKey={key} type="monotone" dot={false} stroke={color} strokeWidth={key === "z0" ? 2 : 1.25} strokeDasharray={dash} isAnimationActive={false} />
  );
  return (
    <div className="h-80 w-full" role="img" aria-label={`Curva de crecimiento con ${points.length} mediciones`}>
      <ResponsiveContainer>
        <ComposedChart margin={{ top: 8, right: 12, bottom: 16, left: -12 }}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis dataKey="x" type="number" domain={["dataMin", "dataMax"]} allowDuplicatedCategory={false} tick={{ fontSize: 12, fill: "var(--muted)" }}
            label={{ value: xLabel, position: "insideBottom", offset: -8, fontSize: 12, fill: "var(--muted)" }} />
          <YAxis domain={["auto", "auto"]} tick={{ fontSize: 12, fill: "var(--muted)" }} unit={` ${unit}`} width={70} />
          <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12 }}
            formatter={(v, k) => [`${v} ${unit}`, String(k) === "y" ? "Paciente" : String(k).replace("z", "").replace(/^(\d)/, "+$1") + " DE"]} labelFormatter={(x) => `${xLabel}: ${x}`} />
          {line("z3", "var(--danger)", "4 3")}
          {line("z2", "var(--warn)")}
          {line("z0", "var(--primary)")}
          {line("z-2", "var(--warn)")}
          {line("z-3", "var(--danger)", "4 3")}
          <Scatter data={points} dataKey="y" fill="var(--text)" line={{ stroke: "var(--text)", strokeWidth: 1.5 }} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
