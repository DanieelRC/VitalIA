/** Somatocarta de Heath-Carter: X = ecto − endo, Y = 2·meso − (endo + ecto). Muestra la evolución (el último punto resaltado). */
export function Somatochart({ points }: { points: { x: number; y: number; label: string }[] }) {
  const W = 260, H = 260, sx = (x: number) => ((x + 9) / 18) * W, sy = (y: number) => H - ((y + 10) / 26) * H;
  // Contorno clásico de la somatocarta (aproximado con sus tres vértices y lados curvos)
  const outline = `M ${sx(-6)} ${sy(-6)} Q ${sx(0)} ${sy(-12)} ${sx(6)} ${sy(-6)} Q ${sx(6)} ${sy(6)} ${sx(0)} ${sy(14)} Q ${sx(-6)} ${sy(6)} ${sx(-6)} ${sy(-6)} Z`;
  const last = points.at(-1);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto w-full max-w-[280px]" role="img" aria-label={last ? `Somatocarta: punto (${last.x}, ${last.y})` : "Somatocarta"}>
      <path d={outline} fill="none" stroke="currentColor" className="text-border" strokeWidth={1.5} />
      <line x1={sx(0)} y1={sy(-10)} x2={sx(0)} y2={sy(16)} stroke="currentColor" className="text-border" strokeDasharray="3 3" />
      <line x1={sx(-9)} y1={sy(0)} x2={sx(9)} y2={sy(0)} stroke="currentColor" className="text-border" strokeDasharray="3 3" />
      <text x={sx(0)} y={14} textAnchor="middle" className="fill-muted text-[10px]">Mesomorfia</text>
      <text x={6} y={H - 8} className="fill-muted text-[10px]">Endomorfia</text>
      <text x={W - 6} y={H - 8} textAnchor="end" className="fill-muted text-[10px]">Ectomorfia</text>
      {points.length > 1 && <polyline points={points.map((p) => `${sx(p.x)},${sy(p.y)}`).join(" ")} fill="none" stroke="currentColor" className="text-primary/40" strokeWidth={1.5} />}
      {points.map((p, i) => (
        <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={p === last ? 6 : 3.5} className={p === last ? "fill-primary" : "fill-primary/40"}>
          <title>{`${p.label}: (${p.x}, ${p.y})`}</title>
        </circle>
      ))}
    </svg>
  );
}
