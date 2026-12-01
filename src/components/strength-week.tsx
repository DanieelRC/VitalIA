"use client";
import { useState, useTransition } from "react";
import { Copy, Plus, Trash2 } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Alert, Button, Card, Field, Input, Select, cn } from "./ui";
import { NumField } from "./studio/macro-studio";
import {
  compareWeeks, guessGroup, itemOneRm, loadsFor, MUSCLE_GROUPS, oneRmHistory, WEEK_DAYS, weekSummary,
  type MuscleGroup, type StrengthItem, type StrengthWeek,
} from "@/lib/nutrition/strength";
import { routineFromWeek } from "@/app/consultorio/formulas/actions";

export type StrengthRecord = { id: string; date: string; week: StrengthWeek };
const GROUP_COLOR: Record<MuscleGroup, string> = {
  pierna: "var(--g-cereales)", gluteo: "var(--g-frutas)", pecho: "var(--g-aoa)", espalda: "var(--g-leche)",
  hombro: "var(--g-verduras)", brazo: "var(--g-grasas)", core: "var(--primary)", otro: "var(--muted)",
};
const LINE_COLORS = ["var(--primary)", "var(--g-aoa)", "var(--g-cereales)", "var(--g-leche)", "var(--g-frutas)"];
const kg = (v: number) => `${v.toLocaleString("es-MX")} kg`;
const newId = () => Math.random().toString(36).slice(2, 10);

/** Rutina semanal de fuerza: ejercicios por día con su carga, 1RM estimada, volumen por grupo y progreso. */
export function StrengthWeekPlanner({ value, onChange, exercises, history, patient }: {
  value: StrengthWeek; onChange: (w: StrengthWeek) => void;
  exercises: { name: string; muscle_group: string | null }[];
  history: StrengthRecord[]; patient: { id: string; name: string } | null;
}) {
  const firstDay = value.items.length ? Math.min(...value.items.map((i) => i.day)) : 0;
  const [day, setDay] = useState(firstDay);
  const [copyTo, setCopyTo] = useState("");
  const items = value.items;
  const set = (list: StrengthItem[]) => onChange({ items: list });
  const upd = (id: string, patch: Partial<StrengthItem>) => set(items.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const add = () => set([...items, { id: newId(), day, name: "", group: "pierna", sets: 3, reps: 10, load: 0 }]);
  const dayItems = items.filter((i) => i.day === day);
  const s = weekSummary(value);
  const prev = history[0]?.week ?? null;
  const cmp = compareWeeks(value, prev);
  const maxGroupVol = Math.max(...s.groups.map((g) => g.volume), 1);
  const catalogGroup = (name: string) => {
    const e = exercises.find((x) => x.name.toLowerCase() === name.trim().toLowerCase());
    return e ? guessGroup(`${e.muscle_group ?? ""} ${e.name}`) : null;
  };

  return (
    <div className="grid gap-4">
      <Card title="Rutina semanal de fuerza">
        <p className="mb-3 text-sm text-muted">Captura cada ejercicio con la carga que usa el paciente. La 1RM se estima con la serie de trabajo (más confiable hasta 12 repeticiones).</p>
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Día de la semana">
          {WEEK_DAYS.map((label, d) => {
            const n = items.filter((i) => i.day === d).length;
            return (
              <button key={d} type="button" role="tab" aria-selected={d === day} onClick={() => setDay(d)}
                className={cn("flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors", d === day ? "border-text bg-text font-semibold text-bg" : "border-border text-muted hover:text-text")}>
                <span className="sm:hidden">{label.slice(0, 3)}</span><span className="hidden sm:inline">{label}</span>
                {n > 0 && <span className={cn("tabular rounded-full px-1.5 text-[11px] font-bold", d === day ? "bg-bg/20" : "bg-primary-soft text-primary")}>{n}</span>}
              </button>
            );
          })}
        </div>

        <datalist id="strength-exercises">{exercises.map((e) => <option key={e.name} value={e.name} />)}</datalist>
        <div className="mt-3 grid gap-2">
          {dayItems.map((it) => {
            const rm = itemOneRm(it);
            return (
              <div key={it.id} className="grid grid-cols-2 items-end gap-2 rounded-xl bg-surface-2 p-2.5 sm:grid-cols-[minmax(0,1fr)_120px_70px_70px_90px_110px_auto]">
                <Field label="Ejercicio" className="col-span-2 sm:col-span-1">
                  <Input list="strength-exercises" value={it.name} placeholder="Ej. Sentadilla" maxLength={120}
                    onChange={(e) => { const g = catalogGroup(e.target.value); upd(it.id, { name: e.target.value, ...(g ? { group: g } : {}) }); }} />
                </Field>
                <Field label="Grupo">
                  <Select value={it.group} onChange={(e) => upd(it.id, { group: e.target.value as MuscleGroup })}>
                    {MUSCLE_GROUPS.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
                  </Select>
                </Field>
                <Field label="Series"><NumField label="Series" value={it.sets} max={20} onCommit={(v) => upd(it.id, { sets: v })} className="[&_input]:h-10" /></Field>
                <Field label="Reps"><NumField label="Repeticiones" value={it.reps} max={50} onCommit={(v) => upd(it.id, { reps: v })} className="[&_input]:h-10" /></Field>
                <Field label="Carga"><NumField label="Carga en kilos" value={it.load} step={2.5} max={600} suffix="kg" onCommit={(v) => upd(it.id, { load: v })} className="[&_input]:h-10" /></Field>
                <div className="flex h-10 flex-col justify-center text-sm">
                  {rm ? <><b className="tabular">1RM {kg(rm.epley)}</b><span className={cn("text-[11px]", rm.reliable ? "text-muted" : "text-warn")}>{rm.reliable ? `trabaja al ${rm.pct} %` : "más de 12 reps: aproximada"}</span></> : <span className="text-xs text-muted">Escribe carga y reps</span>}
                </div>
                <div className="flex justify-end gap-0.5">
                  <button type="button" className="rounded p-2 hover:bg-surface" aria-label="Duplicar ejercicio" onClick={() => set([...items, { ...it, id: newId() }])}><Copy className="size-4" /></button>
                  <button type="button" className="rounded p-2 text-danger hover:bg-surface" aria-label="Quitar ejercicio" onClick={() => set(items.filter((x) => x.id !== it.id))}><Trash2 className="size-4" /></button>
                </div>
              </div>
            );
          })}
          {!dayItems.length && <p className="rounded-xl border border-dashed border-border px-3 py-4 text-center text-sm text-muted">Sin ejercicios el {WEEK_DAYS[day].toLowerCase()}.</p>}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={add}><Plus className="size-4" /> Agregar ejercicio</Button>
          {dayItems.length > 0 && (
            <div className="flex items-center gap-1.5">
              <Select value={copyTo} onChange={(e) => setCopyTo(e.target.value)} aria-label="Copiar este día a" className="!h-8 max-w-40 text-sm">
                <option value="">Copiar día a…</option>
                {WEEK_DAYS.map((l, d) => d !== day && <option key={d} value={d}>{l}</option>)}
              </Select>
              <Button type="button" variant="ghost" size="sm" disabled={copyTo === ""} onClick={() => {
                const to = Number(copyTo);
                set([...items, ...dayItems.map((i) => ({ ...i, id: newId(), day: to }))]); setDay(to); setCopyTo("");
              }}>Copiar</Button>
            </div>
          )}
        </div>
      </Card>

      {s.best.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
          <Card title="Fuerza máxima por ejercicio">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm">
                <thead><tr className="text-left text-xs text-muted"><th className="py-1.5 font-medium">Ejercicio</th><th className="font-medium">1RM</th><th className="font-medium">60 %</th><th className="font-medium">70 %</th><th className="font-medium">80 %</th><th className="font-medium">90 %</th>{prev && <th className="font-medium">vs. anterior</th>}</tr></thead>
                <tbody className="divide-y divide-border">
                  {cmp.map((b) => (
                    <tr key={b.name}>
                      <td className="py-1.5"><span className="mr-1.5 inline-block size-2 rounded-full" style={{ background: GROUP_COLOR[b.group] }} />{b.name}</td>
                      <td className="tabular font-semibold">{kg(b.oneRm)}</td>
                      {loadsFor(b.oneRm).map((l) => <td key={l.pct} className="tabular text-muted">{l.kg}</td>)}
                      {prev && <td className={cn("tabular font-semibold", b.diffKg == null ? "text-muted" : b.diffKg > 0 ? "text-primary" : b.diffKg < 0 ? "text-danger" : "text-muted")}>
                        {b.diffKg == null ? "nuevo" : `${b.diffKg > 0 ? "↑ +" : b.diffKg < 0 ? "↓ " : ""}${b.diffKg} kg (${b.diffPct} %)`}
                      </td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-muted">1RM = carga × (1 + reps ÷ 30) (Epley). Cargas en kg redondeadas a 0.5.{prev ? ` Comparado con el registro del ${history[0].date}.` : ""}</p>
          </Card>
          <Card title="Resumen de la semana">
            <dl className="tabular mb-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-surface-2 p-2"><dt className="text-[11px] text-muted">Días</dt><dd className="font-display text-xl font-extrabold">{s.trainingDays}</dd></div>
              <div className="rounded-xl bg-surface-2 p-2"><dt className="text-[11px] text-muted">Series</dt><dd className="font-display text-xl font-extrabold">{s.totalSets}</dd></div>
              <div className="rounded-xl bg-surface-2 p-2"><dt className="text-[11px] text-muted">Volumen</dt><dd className="font-display text-xl font-extrabold">{(s.totalVolume / 1000).toFixed(1)} t</dd></div>
            </dl>
            <ul className="grid gap-2">
              {s.groups.map((g) => (
                <li key={g.key}>
                  <div className="flex justify-between text-sm"><span>{g.label}</span><span className="tabular text-muted">{g.sets} series · {kg(g.volume)}</span></div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full" style={{ width: `${(g.volume / maxGroupVol) * 100}%`, background: GROUP_COLOR[g.key] }} /></div>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted">Volumen = series × repeticiones × carga.</p>
          </Card>
        </div>
      )}

      {history.length > 0 && <ProgressChart records={history} current={value} />}
      {patient && <AssignRoutine patient={patient} week={value} disabled={!s.best.length && !items.some((i) => i.name.trim())} />}
    </div>
  );
}

function ProgressChart({ records, current }: { records: StrengthRecord[]; current: StrengthWeek }) {
  const h = oneRmHistory([...records, { date: "Actual", week: current }].map((r) => ({ ...r, date: r.date === "Actual" ? "9999" : r.date })));
  const [pick, setPick] = useState<string[]>(() => h.exercises.slice(0, 3).map((e) => e.key));
  if (!h.exercises.length) return null;
  const data = h.points.map((p) => ({ ...p, date: p.date === "9999" ? "Actual" : p.date.slice(5) }));
  return (
    <Card title="Evolución de la 1RM">
      <div className="mb-2 flex flex-wrap gap-1.5">
        {h.exercises.map((e) => (
          <button key={e.key} type="button" aria-pressed={pick.includes(e.key)} onClick={() => setPick((l) => (l.includes(e.key) ? l.filter((x) => x !== e.key) : [...l, e.key].slice(-5)))}
            className={cn("rounded-full border px-2.5 py-1 text-xs", pick.includes(e.key) ? "border-primary bg-primary-soft font-semibold text-primary" : "border-border text-muted")}>{e.name}</button>
        ))}
      </div>
      <div className="h-64 w-full" role="img" aria-label={`1RM de ${pick.length} ejercicios en ${data.length} registros`}>
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 4, left: -16 }}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
            <XAxis dataKey="date" tick={{ fontSize: 11, fill: "var(--muted)" }} />
            <YAxis tick={{ fontSize: 11, fill: "var(--muted)" }} unit=" kg" width={64} />
            <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12 }} />
            {pick.map((k, i) => <Line key={k} dataKey={k} name={h.exercises.find((e) => e.key === k)?.name} stroke={LINE_COLORS[i % LINE_COLORS.length]} strokeWidth={2} connectNulls isAnimationActive={false} />)}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

function AssignRoutine({ patient, week, disabled }: { patient: { id: string; name: string }; week: StrengthWeek; disabled: boolean }) {
  const [name, setName] = useState(`Fuerza · ${new Date().toLocaleDateString("es-MX", { day: "numeric", month: "short" })}`);
  const [msg, setMsg] = useState<{ tone: "primary" | "danger"; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <Card title={`Asignar a ${patient.name}`}>
      <p className="mb-3 text-sm text-muted">Crea una rutina con estos ejercicios, días y cargas, y la asigna al paciente para que la vea en su portal.</p>
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Nombre de la rutina" className="min-w-56 flex-1"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} /></Field>
        <Button type="button" disabled={pending || disabled} onClick={() => start(async () => {
          const r = await routineFromWeek(patient.id, name, week);
          setMsg("error" in r ? { tone: "danger", text: r.error! } : { tone: "primary", text: "Rutina creada y asignada. El paciente ya la ve en su portal." });
        })}>{pending ? "Asignando…" : "Asignar como rutina"}</Button>
      </div>
      {msg && <div className="mt-3"><Alert tone={msg.tone}>{msg.text}</Alert></div>}
    </Card>
  );
}
