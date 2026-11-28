"use client";
import dynamic from "next/dynamic";
import { useState } from "react";
import { AddressSearch, type GeoResult } from "@/components/address-search";
import { ActionForm, SubmitButton, type FormState } from "@/components/form";
import { Field, Input, Select } from "@/components/ui";

const MapView = dynamic(() => import("@/components/map-view").then((m) => m.MapView), { ssr: false, loading: () => <div className="h-56 animate-pulse rounded-2xl bg-surface-2" /> });
const DAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

/** Alta de una sede: se busca la dirección y se puede ajustar el pin tocando el mapa. */
export function LocationForm({ action }: { action: (p: FormState, fd: FormData) => Promise<FormState> }) {
  const [geo, setGeo] = useState<GeoResult | null>(null);
  return (
    <ActionForm action={action} resetOnOk className="grid gap-3">
      <AddressSearch onSelect={setGeo} />
      {geo && (
        <>
          <MapView className="h-56" points={[{ lat: geo.lat, lng: geo.lng, label: "Tu consultorio" }]} zoom={16} onPick={(p) => setGeo({ ...geo, ...p })} />
          <p className="text-xs text-muted">Toca el mapa para mover el punto si no quedó exacto.</p>
        </>
      )}
      <input type="hidden" name="lat" value={geo?.lat ?? ""} />
      <input type="hidden" name="lng" value={geo?.lng ?? ""} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Dirección completa"><Input name="address" defaultValue={geo?.label.split(",").slice(0, 4).join(",") ?? ""} key={geo?.label} required /></Field>
        <Field label="Colonia y alcaldía o municipio" hint="Para que te encuentren al buscar por zona"><Input name="area" defaultValue={geo?.area ?? ""} key={geo?.area} /></Field>
        <Field label="Nombre de la sede"><Input name="label" defaultValue="Consultorio" /></Field>
        <Field label="Referencias"><Input name="reference" placeholder="Piso 3, frente al parque…" /></Field>
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" name="parking" />Estacionamiento</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="accessible" />Acceso para silla de ruedas</label>
      </div>
      <div><SubmitButton size="sm">Agregar sede</SubmitButton></div>
    </ActionForm>
  );
}

/** Zonas a domicilio: radio desde un punto o una zona por nombre (incluida o excluida), con costo y días. */
export function AreaForm({ action }: { action: (p: FormState, fd: FormData) => Promise<FormState> }) {
  const [kind, setKind] = useState<"radio" | "zona">("radio");
  const [geo, setGeo] = useState<GeoResult | null>(null);
  const [km, setKm] = useState("5");
  return (
    <ActionForm action={action} resetOnOk className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Tipo">
          <Select name="kind" value={kind} onChange={(e) => setKind(e.target.value as "radio" | "zona")}>
            <option value="radio">Radio en km desde un punto</option>
            <option value="zona">Colonia, alcaldía o municipio</option>
          </Select>
        </Field>
        {kind === "zona" ? (
          <>
            <Field label="Nombre de la zona"><Input name="name" placeholder="Coyoacán" required /></Field>
            <Field label="¿Vas o no vas?">
              <Select name="include" defaultValue="si"><option value="si">Sí voy (incluir)</option><option value="no">No voy (excluir)</option></Select>
            </Field>
          </>
        ) : (
          <Field label="Kilómetros"><Input name="radius_km" value={km} onChange={(e) => setKm(e.target.value)} inputMode="decimal" required /></Field>
        )}
      </div>
      {kind === "radio" && (
        <>
          <AddressSearch onSelect={setGeo} placeholder="Punto central: tu casa, consultorio o colonia" />
          {geo && <MapView className="h-56" points={[{ lat: geo.lat, lng: geo.lng, radiusKm: Number(km) || 0, label: "Centro" }]} zoom={11} onPick={(p) => setGeo({ ...geo, ...p })} />}
          <input type="hidden" name="lat" value={geo?.lat ?? ""} />
          <input type="hidden" name="lng" value={geo?.lng ?? ""} />
          <input type="hidden" name="name" value={geo?.area ?? ""} />
        </>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Costo extra por traslado ($)"><Input name="extra_fee" inputMode="decimal" defaultValue="0" /></Field>
        <Field label="Anticipación mínima (horas)"><Input name="min_notice_hours" inputMode="numeric" defaultValue="24" /></Field>
        <Field label="Notas"><Input name="notes" placeholder="Solo fines de semana…" /></Field>
      </div>
      <fieldset className="flex flex-wrap gap-2 text-sm">
        <legend className="mb-1 text-sm">Días que vas (vacío = todos)</legend>
        {DAYS.map((d, i) => <label key={d} className="flex min-h-9 items-center gap-1.5 rounded-full border border-border px-3 has-[:checked]:border-primary has-[:checked]:bg-primary-soft"><input type="checkbox" name="days" value={i} className="size-3.5" />{d}</label>)}
      </fieldset>
      <div><SubmitButton size="sm">Agregar</SubmitButton></div>
    </ActionForm>
  );
}
