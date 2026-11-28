import { Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { patientMeter, proMeter, type PatientMeter, type ProMeter } from "@/lib/ai/meter";

const BAR = { primary: "var(--primary)", warn: "var(--warn)", danger: "var(--danger)" } as const;

function Bar({ pct, tone, label }: { pct: number; tone: keyof typeof BAR; label: string }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.max(pct, 2)}%`, background: BAR[tone] }} />
    </div>
  );
}

/** Medidor del asistente IA en consultas aproximadas (nunca dólares ni tokens). */
export async function AiMeter({ compact = false }: { compact?: boolean }) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_ai_meter");
  if (!data) return null;
  const d = data as ({ role: "nutriologo" } & ProMeter) | ({ role: "paciente" } & PatientMeter);

  if (d.role === "nutriologo") {
    const m = proMeter(d);
    return (
      <div className={compact ? "grid gap-1.5 rounded-xl border border-border bg-surface px-3 py-2" : "grid gap-2 rounded-2xl border border-border bg-surface px-4 py-3"}>
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
          <span className="inline-flex items-center gap-1.5 font-semibold"><Sparkles className="size-4 text-primary" aria-hidden />{compact ? "Consultas de IA" : "Uso del asistente este mes"}</span>
          <span className="text-muted">{m.enabled ? <>Te quedan <strong className="text-text">≈ {m.remaining}</strong> de ≈ {m.total}{compact ? "" : " consultas"}</> : "En pausa"}</span>
        </div>
        <Bar pct={m.pct} tone={m.tone} label="Uso del asistente este mes" />
        {!compact && <p className="text-xs text-muted">{m.pct} % usado · {m.used} {m.used === 1 ? "consulta" : "consultas"} este mes (incluye los mensajes de tus pacientes a Vita, que gastan unas 3 veces menos). Se renueva el día 1.</p>}
      </div>
    );
  }
  const m = patientMeter(d);
  return (
    <div className={compact ? "grid gap-1.5 rounded-xl border border-border bg-surface px-3 py-2" : "grid gap-2 rounded-2xl border border-border bg-surface px-4 py-3"}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span className="inline-flex items-center gap-1.5 font-semibold"><Sparkles className="size-4 text-primary" aria-hidden />{compact ? "Mensajes con Vita" : "Tus mensajes con Vita"}</span>
        <span className="text-muted">{m.blocked ?? <>Hoy {m.leftToday} de {m.dailyLimit} · mes ≈ {m.monthLeft}</>}</span>
      </div>
      <Bar pct={m.monthPct} tone={m.monthPct >= 100 ? "danger" : m.monthPct >= 80 ? "warn" : "primary"} label="Uso de Vita este mes" />
      {!compact && <p className="text-xs text-muted">Este mes te quedan ≈ {m.monthLeft} mensajes. Se renueva el día 1.</p>}
    </div>
  );
}
