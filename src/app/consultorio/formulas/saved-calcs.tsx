"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { Alert, Badge, Card, Select } from "@/components/ui";
import { assignCalculation, deleteCalculation } from "./actions";
import { KIND_LABEL } from "@/lib/calc-kinds";

type Item = { id: string; kind: string; title: string; note: string | null; created_at: string; patient_id: string | null; results: { label: string; value: string }[] };

/** Cálculos guardados del consultorio: abrir, asignar a paciente y borrar. */
export function SavedCalcs({ items, patients }: { items: Item[]; patients: { id: string; name: string }[] }) {
  const router = useRouter();
  const [filter, setFilter] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const names = new Map(patients.map((p) => [p.id, p.name]));
  const shown = items.filter((i) => !filter || (filter === "none" ? !i.patient_id : i.patient_id === filter));
  const run = (fn: () => Promise<{ error?: string } | { ok: true }>) => start(async () => { const r = await fn(); setErr("error" in r && r.error ? r.error : null); router.refresh(); });

  return (
    <Card title="Cálculos guardados" className="mt-8" actions={items.length > 0 && (
      <Select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filtrar por paciente" className="!h-8 max-w-52 text-sm">
        <option value="">Todos</option><option value="none">Sin paciente</option>
        {patients.filter((p) => items.some((i) => i.patient_id === p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </Select>
    )}>
      {err && <div className="mb-3"><Alert tone="danger">{err}</Alert></div>}
      {!shown.length ? <p className="text-sm text-muted">{items.length ? "Nada con este filtro." : "Aún no guardas cálculos. Usa «Guardar cálculo» debajo de la calculadora."}</p> : (
        <ul className="divide-y divide-border">
          {shown.map((c) => (
            <li key={c.id} className="grid gap-1.5 py-2.5 sm:grid-cols-[1fr_auto] sm:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/consultorio/formulas?calc=${c.id}`} className="truncate font-semibold hover:text-primary">{c.title}</Link>
                  <Badge tone="info">{KIND_LABEL[c.kind] ?? c.kind}</Badge>
                  <span className="text-xs text-muted">{new Date(c.created_at).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" })}</span>
                </div>
                {c.results.length > 0 && <p className="mt-0.5 truncate text-xs text-muted">{c.results.slice(0, 3).map((r) => `${r.label}: ${r.value}`).join(" · ")}</p>}
                {c.note && <p className="mt-0.5 truncate text-xs">{c.note}</p>}
              </div>
              <div className="flex items-center gap-1.5">
                <Select value={c.patient_id ?? ""} disabled={pending} aria-label={`Paciente de ${c.title}`} className="!h-8 max-w-48 text-sm"
                  onChange={(e) => run(() => assignCalculation(c.id, e.target.value || null))}>
                  <option value="">Sin paciente</option>
                  {c.patient_id && !names.has(c.patient_id) && <option value={c.patient_id}>Paciente</option>}
                  {patients.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
                <button type="button" disabled={pending} className="rounded p-2 text-danger hover:bg-surface-2" aria-label={`Borrar ${c.title}`}
                  onClick={() => { if (confirm(`¿Borrar «${c.title}»? No se puede deshacer.`)) run(() => deleteCalculation(c.id)); }}><Trash2 className="size-4" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
