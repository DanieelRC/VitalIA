"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { LocateFixed, SlidersHorizontal } from "lucide-react";
import { AddressSearch } from "@/components/address-search";
import { Input, Select } from "@/components/ui";
import { MODALITY_LABEL } from "@/lib/directory";
import { SPECIALTY_KEYS, SPECIALTY_LABEL } from "@/lib/specialties";

/** Búsqueda del directorio: «cerca de ti» (ubicación del navegador, no se guarda), zona escrita y filtros en la URL. */
export function SearchBar() {
  const router = useRouter();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const go = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) if (v) p.set(k, v); else p.delete(k);
    p.delete("pagina");
    start(() => router.push(`/nutriologos?${p}`, { scroll: false }));
  };

  const nearMe = () => {
    if (!navigator.geolocation) return setMsg("Tu navegador no comparte ubicación; escribe tu colonia.");
    setMsg("Buscando tu ubicación…");
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const lat = pos.coords.latitude.toFixed(4), lng = pos.coords.longitude.toFixed(4);
      let area = "";
      try { const r = await fetch(`/api/geocode?lat=${lat}&lng=${lng}`).then((x) => x.json()); area = r.results?.[0]?.area ?? ""; } catch { /* sin zona */ }
      setMsg(null);
      go({ lat, lng, zona: area || null, orden: sp.get("orden") ?? "distance" });
    }, () => setMsg("No diste permiso de ubicación. Escribe tu colonia o ciudad."), { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 });
  };

  const sel = (k: string, label: string, options: [string, string][]) => (
    <Select value={sp.get(k) ?? ""} onChange={(e) => go({ [k]: e.target.value || null })} aria-label={label} className="min-h-10 py-1.5 text-sm sm:w-auto">
      <option value="">{label}</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </Select>
  );

  return (
    <div className="grid gap-3" aria-busy={pending}>
      <div className="grid gap-2 sm:grid-cols-[auto_minmax(0,1fr)]">
        <button type="button" onClick={nearMe} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-primary-fg hover:brightness-110">
          <LocateFixed className="size-4" aria-hidden />Encontrar nutriólogos cerca de ti
        </button>
        <AddressSearch placeholder="o escribe tu colonia, ciudad o código postal" onSelect={(r) => go({ lat: r.lat.toFixed(4), lng: r.lng.toFixed(4), zona: r.area || r.label.split(",").slice(0, 2).join(","), orden: sp.get("orden") ?? "distance" })} />
      </div>
      {msg && <p className="text-sm text-muted" role="status">{msg}</p>}
      {sp.get("zona") && (
        <p className="text-sm">Cerca de <strong>{sp.get("zona")}</strong> · <button type="button" className="font-semibold text-primary hover:underline" onClick={() => go({ lat: null, lng: null, zona: null, radio: null, orden: null })}>quitar ubicación</button></p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border px-4 text-sm font-semibold hover:bg-surface-2 sm:hidden">
          <SlidersHorizontal className="size-4" aria-hidden />Filtros
        </button>
        <div className={`${open ? "grid" : "hidden"} w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap`}>
          {sel("especialidad", "Especialidad", SPECIALTY_KEYS.map((k) => [k, SPECIALTY_LABEL[k]]))}
          {sel("modalidad", "Modalidad", Object.entries(MODALITY_LABEL))}
          {sel("precio", "Precio máximo", [["500", "Hasta $500"], ["800", "Hasta $800"], ["1200", "Hasta $1,200"], ["2000", "Hasta $2,000"]])}
          {sel("calificacion", "Calificación", [["4.5", "4.5 o más"], ["4", "4 o más"], ["3", "3 o más"]])}
          {sp.get("lat") && sel("radio", "Distancia", [["3", "Hasta 3 km"], ["5", "Hasta 5 km"], ["10", "Hasta 10 km"], ["25", "Hasta 25 km"]])}
          {sel("sexo", "Nutriólogo(a)", [["mujer", "Mujer"], ["hombre", "Hombre"]])}
          {sel("idioma", "Idioma", [["inglés", "Inglés"], ["lengua de señas", "Lengua de señas"], ["náhuatl", "Náhuatl"], ["maya", "Maya"]])}
          <label className="flex min-h-10 items-center gap-2 rounded-full border border-border px-3 text-sm">
            <input type="checkbox" checked={sp.get("domicilio") === "1"} onChange={(e) => go({ domicilio: e.target.checked ? "1" : null })} disabled={!sp.get("lat") && !sp.get("zona")} />A domicilio en mi zona
          </label>
          <label className="flex min-h-10 items-center gap-2 rounded-full border border-border px-3 text-sm">
            <input type="checkbox" checked={sp.get("tarjeta") === "1"} onChange={(e) => go({ tarjeta: e.target.checked ? "1" : null })} />Acepta tarjeta
          </label>
          <Input defaultValue={sp.get("q") ?? ""} placeholder="Nombre o palabra clave" aria-label="Buscar por nombre" className="min-h-10 py-1.5 text-sm sm:w-52"
            onKeyDown={(e) => { if (e.key === "Enter") go({ q: (e.target as HTMLInputElement).value.trim() || null }); }} />
        </div>
        <div className="ml-auto">
          {sel("orden", "Mejor calificados", [["distance", "Más cercanos"], ["price", "Menor precio"], ["reviews", "Más reseñas"]])}
        </div>
      </div>
    </div>
  );
}
