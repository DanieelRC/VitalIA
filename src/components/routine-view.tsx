import { Badge } from "./ui";
import { WEEK_DAYS } from "@/lib/nutrition/strength";

export type Routine = {
  id: string; name: string; type: string; level: string | null; goal: string | null; notes: string | null;
  items: { name: string; sets?: number; reps?: string; rest_s?: number; duration_min?: number; intensity?: string; load_kg?: number; day?: number }[];
};

const TYPE: Record<string, string> = { aerobico: "Aeróbica", anaerobico: "Anaeróbica / fuerza", mixto: "Mixta" };

export function RoutineView({ r }: { r: Routine }) {
  // Con días asignados se agrupa por día; sin días, una sola lista como antes
  const byDay = r.items.some((it) => it.day != null);
  const groups: [number | null, { it: Routine["items"][number]; i: number }[]][] = byDay
    ? [...new Set(r.items.map((it) => it.day ?? 7))].sort((a, b) => a - b).map((d) => [d === 7 ? null : d, r.items.map((it, i) => ({ it, i })).filter(({ it }) => (it.day ?? 7) === d)])
    : [[null, r.items.map((it, i) => ({ it, i }))]];
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-1">
        <Badge tone="info">{TYPE[r.type] ?? r.type}</Badge>{r.level && <Badge>{r.level}</Badge>}
      </div>
      {r.goal && <p className="text-sm"><span className="text-muted">Objetivo:</span> {r.goal}</p>}
      {groups.map(([day, items]) => (
        <div key={day ?? "todos"}>
          {day !== null && <p className="mt-3 text-xs font-bold uppercase tracking-wide text-muted">{WEEK_DAYS[day]}</p>}
          <ol className="mt-1 divide-y divide-border text-sm">
            {items.map(({ it, i }) => (
              <li key={i} className="flex flex-wrap justify-between gap-2 py-1.5">
                <span className="font-medium">{i + 1}. {it.name}</span>
                <span className="text-muted">
                  {[it.sets && it.reps ? `${it.sets} × ${it.reps}` : it.reps, it.load_kg ? `${it.load_kg} kg` : null, it.duration_min && `${it.duration_min} min`, it.rest_s && `descanso ${it.rest_s} s`,
                    it.intensity && it.intensity !== `${it.load_kg} kg` ? it.intensity : null]
                    .filter(Boolean).join(" · ")}
                </span>
              </li>
            ))}
          </ol>
        </div>
      ))}
      {r.notes && <p className="mt-2 text-sm text-muted">{r.notes}</p>}
    </div>
  );
}
