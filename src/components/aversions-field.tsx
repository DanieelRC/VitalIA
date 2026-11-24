"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import type { Aversion } from "@/lib/aversions";
import { Button, Input, Select } from "./ui";

/** Lista editable de alimentos rechazados; se envía como JSON en el campo oculto `food_aversions`. */
export function AversionsField({ initial = [] }: { initial?: Aversion[] }) {
  const [rows, setRows] = useState<Aversion[]>(initial);
  const set = (i: number, patch: Partial<Aversion>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const clean = rows.filter((r) => r.food.trim().length >= 2);

  return (
    <div className="flex flex-col gap-2 text-sm">
      <input type="hidden" name="food_aversions" value={JSON.stringify(clean)} />
      {rows.length === 0 && <p className="text-xs text-muted">Sin alimentos rechazados.</p>}
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[1fr_auto_auto] items-center gap-2 sm:grid-cols-[1fr_9rem_9rem_auto]">
          <Input aria-label="Alimento" placeholder="Ej. cebolla" value={r.food} maxLength={60} onChange={(e) => set(i, { food: e.target.value })} className="col-span-3 sm:col-span-1" />
          <Select aria-label={`Qué hacer con ${r.food || "el alimento"}`} value={r.mode} onChange={(e) => set(i, { mode: e.target.value as Aversion["mode"] })}>
            <option value="evitar">Evitar</option>
            <option value="reducir">Reducir</option>
          </Select>
          {r.mode === "reducir" ? (
            <label className="flex items-center gap-1.5 text-xs text-muted">
              máx.
              <span className="w-14"><Input type="number" min={0} max={21} value={r.max_week} onChange={(e) => set(i, { max_week: Number(e.target.value) || 0 })} aria-label="Máximo de veces por semana" /></span>
              /sem
            </label>
          ) : <span />}
          <Button type="button" size="sm" variant="ghost" aria-label={`Quitar ${r.food || "alimento"}`} onClick={() => setRows((x) => x.filter((_, j) => j !== i))}>
            <X className="size-4" />
          </Button>
        </div>
      ))}
      <div>
        <Button type="button" size="sm" variant="secondary" onClick={() => setRows((r) => [...r, { food: "", mode: "evitar", max_week: 1 }])}>
          <Plus className="size-4" /> Agregar alimento
        </Button>
      </div>
      <p className="text-xs text-muted">«Evitar» lo saca del menú cíclico; «Reducir» permite usarlo hasta el máximo de veces por semana.</p>
    </div>
  );
}
