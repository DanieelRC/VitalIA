// Medidor de uso del asistente IA en «consultas» en lugar de dólares y tokens.
// Promedios medidos en producción: una consulta del nutriólogo (agente con herramientas) ≈ 0.035 USD y ~5 600 tokens;
// un mensaje de paciente a Vita ≈ 0.01 USD y ~1 100 tokens. Si el consultorio ya tiene historial, se usa su promedio real.

export const COST_PER_PRO_QUERY = 0.035;
export const COST_PER_PATIENT_MSG = 0.01;
export const TOKENS_PER_PATIENT_MSG = 1100;

/** Redondea hacia abajo a una cifra fácil de leer (≈ 85, ≈ 140, ≈ 570). */
export function friendly(raw: number) {
  const n = raw + 1e-6; // evita que 199.999… se muestre como 195
  if (!Number.isFinite(n) || raw <= 0) return 0;
  if (n < 20) return Math.floor(n);
  if (n < 200) return Math.floor(n / 5) * 5;
  return Math.floor(n / 10) * 10;
}

/** Consultas aproximadas que alcanza un presupuesto. */
export const queriesFor = (usd: number, avg = COST_PER_PRO_QUERY) => friendly(usd / avg);
/** Presupuesto para un número de consultas (al guardar el límite en Ajustes). */
export const budgetForQueries = (q: number, avg = COST_PER_PRO_QUERY) => Math.round(q * avg * 100) / 100;
export const messagesForTokens = (tokens: number) => friendly(tokens / TOKENS_PER_PATIENT_MSG);
export const tokensForMessages = (msgs: number) => Math.round(msgs * TOKENS_PER_PATIENT_MSG);

export type ProMeter = { enabled: boolean; budget: number; spent: number; calls: number; avg_pro: number | null; avg_patient: number | null; pro_reserve_pct: number };
export type PatientMeter = { enabled: boolean; today: number; daily_limit: number; month_tokens: number; month_tokens_limit: number; month_msgs: number; clinic_available: boolean };

export function proMeter(m: ProMeter) {
  const avg = Number(m.avg_pro) || COST_PER_PRO_QUERY;
  const budget = Number(m.budget), spent = Number(m.spent);
  const pct = budget > 0 ? Math.min(100, Math.round((spent / budget) * 100)) : 100;
  return {
    pct, used: m.calls, total: queriesFor(budget, avg), remaining: queriesFor(Math.max(0, budget - spent), avg),
    tone: (pct >= 100 ? "danger" : pct >= 80 ? "warn" : "primary") as "danger" | "warn" | "primary",
    enabled: m.enabled,
  };
}

export function patientMeter(m: PatientMeter) {
  const leftToday = Math.max(0, m.daily_limit - m.today);
  const monthPct = m.month_tokens_limit > 0 ? Math.min(100, Math.round((m.month_tokens / m.month_tokens_limit) * 100)) : 100;
  const monthLeft = messagesForTokens(Math.max(0, m.month_tokens_limit - m.month_tokens));
  const blocked = !m.enabled ? "El asistente está en pausa." : !m.clinic_available ? "El uso del mes del consultorio se agotó." : leftToday === 0 ? "Ya usaste tus mensajes de hoy." : monthPct >= 100 ? "Ya usaste tus mensajes del mes." : null;
  return { leftToday, dailyLimit: m.daily_limit, monthPct, monthLeft, blocked };
}

/** Largo de las respuestas (en lugar de «tokens de respuesta»). */
export const RESPONSE_LENGTH = {
  paciente: [{ label: "Corta", tokens: 400 }, { label: "Normal", tokens: 800 }, { label: "Detallada", tokens: 1500 }],
  nutriologo: [{ label: "Corta", tokens: 1000 }, { label: "Normal", tokens: 2000 }, { label: "Detallada", tokens: 4000 }],
} as const;
export const nearestLength = (who: keyof typeof RESPONSE_LENGTH, tokens: number) =>
  RESPONSE_LENGTH[who].reduce((a, b) => (Math.abs(b.tokens - tokens) < Math.abs(a.tokens - tokens) ? b : a)).tokens;
