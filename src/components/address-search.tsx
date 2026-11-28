"use client";
import { useState } from "react";
import { Search } from "lucide-react";
import { Input } from "./ui";

export type GeoResult = { lat: number; lng: number; label: string; area: string };

/** Busca una dirección o colonia en OpenStreetMap y devuelve el punto elegido. */
export function AddressSearch({ onSelect, placeholder = "Calle, número, colonia, ciudad", autoFocus }: { onSelect: (r: GeoResult) => void; placeholder?: string; autoFocus?: boolean }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<GeoResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const search = async () => {
    if (q.trim().length < 3) return;
    setLoading(true); setError(null);
    try {
      const r = await fetch(`/api/geocode?q=${encodeURIComponent(q.trim())}`);
      const j = await r.json();
      if (!r.ok) setError(j.error ?? "No se pudo buscar.");
      setResults(j.results ?? []);
    } catch { setError("No se pudo buscar. Revisa tu conexión."); }
    setLoading(false);
  };

  return (
    <div className="grid gap-2">
      <div className="flex gap-2">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} autoFocus={autoFocus} aria-label="Buscar dirección"
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void search(); } }} />
        <button type="button" onClick={search} disabled={loading} className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-border px-4 text-sm font-semibold hover:bg-surface-2 disabled:opacity-60">
          <Search className="size-4" aria-hidden />{loading ? "Buscando…" : "Buscar"}
        </button>
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
      {results && (results.length ? (
        <ul className="grid max-h-56 gap-1 overflow-y-auto rounded-xl border border-border p-1" role="listbox" aria-label="Resultados">
          {results.map((r, i) => (
            <li key={i}><button type="button" role="option" aria-selected={false} onClick={() => { onSelect(r); setResults(null); setQ(r.label.split(",").slice(0, 3).join(",")); }}
              className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-2">{r.label}</button></li>
          ))}
        </ul>
      ) : <p className="text-sm text-muted">Sin resultados. Prueba con colonia y ciudad.</p>)}
    </div>
  );
}
