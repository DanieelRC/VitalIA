import { NextResponse } from "next/server";

// Geocodificación con OpenStreetMap (Nominatim) desde el servidor: respeta su política de uso (User-Agent propio,
// caché de un día, pocas consultas por IP) y nunca recibe datos de pacientes, solo el texto que se busca o un punto.
const UA = "VitalIA/1.0 (directorio de nutriologos)";
const hits = new Map<string, number[]>();

function limited(ip: string) {
  const now = Date.now(), list = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  list.push(now);
  hits.set(ip, list);
  return list.length > 20;
}

type Nom = { lat: string; lon: string; display_name: string; address?: Record<string, string> };
const areaOf = (a: Record<string, string> = {}) =>
  [a.neighbourhood ?? a.suburb ?? a.quarter, a.city_district ?? a.borough ?? a.town ?? a.village, a.city ?? a.county, a.state].filter(Boolean).join(", ");

export async function GET(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (limited(ip)) return NextResponse.json({ error: "Demasiadas búsquedas, espera un momento." }, { status: 429 });
  const u = new URL(req.url);
  const q = u.searchParams.get("q")?.trim().slice(0, 200);
  const lat = Number(u.searchParams.get("lat")), lng = Number(u.searchParams.get("lng"));
  let url: string;
  if (q && q.length >= 3) {
    url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6&countrycodes=mx&accept-language=es&q=${encodeURIComponent(q)}`;
  } else if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
    // Se redondea el punto (~100 m) para no enviar la ubicación exacta
    url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=16&accept-language=es&lat=${lat.toFixed(3)}&lon=${lng.toFixed(3)}`;
  } else {
    return NextResponse.json({ results: [] });
  }
  const res = await fetch(url, { headers: { "User-Agent": UA }, next: { revalidate: 86400 } }).catch(() => null);
  if (!res?.ok) return NextResponse.json({ error: "El servicio de mapas no respondió." }, { status: 502 });
  const data = (await res.json()) as Nom | Nom[];
  const list = (Array.isArray(data) ? data : [data]).filter((d) => d?.lat);
  return NextResponse.json({
    results: list.map((d) => ({ lat: Number(d.lat), lng: Number(d.lon), label: d.display_name, area: areaOf(d.address) })),
  }, { headers: { "cache-control": "public, max-age=3600" } });
}
