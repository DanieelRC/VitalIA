// Directorio de nutriólogos: tipos y cálculos puros (cotización, distancia, zonas, slug) que comparten
// el perfil público, el formulario de solicitud y el servidor.

export const MODALITY_LABEL = { consultorio: "En consultorio", domicilio: "A domicilio", en_linea: "En línea" } as const;
export type Modality = keyof typeof MODALITY_LABEL;
export const PAYMENT_LABEL = { efectivo: "Efectivo", tarjeta: "Tarjeta", transferencia: "Transferencia" } as const;
export const LANGUAGES = ["español", "inglés", "francés", "portugués", "lengua de señas", "náhuatl", "maya"] as const;

export type Service = {
  id: string; name: string; description: string | null; modality: Modality; duration_min: number; price: number;
  price_from: boolean; is_first: boolean; sessions: number; promo_price: number | null; promo_until: string | null; active?: boolean; sort?: number;
};
export type Area = {
  id: string; kind: "radio" | "zona"; name: string | null; include: boolean; lat: number | null; lng: number | null; radius_km: number | null;
  extra_fee: number; days: number[] | null; min_notice_hours: number; notes: string | null;
};
export type Location = { id: string; label: string; address: string; area: string | null; lat: number; lng: number; reference: string | null; parking: boolean; accessible: boolean };

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

/** Precio vigente de un servicio (promoción si no ha vencido). */
export function effectivePrice(s: Pick<Service, "price" | "promo_price" | "promo_until">, today = new Date().toISOString().slice(0, 10)) {
  return s.promo_price != null && s.promo_until && s.promo_until >= today ? Number(s.promo_price) : Number(s.price);
}

/**
 * ¿Atiende a domicilio en este punto? Una zona excluida por nombre gana; si no, basta un radio que lo cubra o una zona
 * incluida por nombre. Devuelve la zona que aplica (para su costo extra) o el motivo.
 */
export function matchArea(areas: Area[], point: { lat?: number | null; lng?: number | null; area?: string | null }): { ok: true; area: Area } | { ok: false; reason: string } {
  const text = (point.area ?? "").toLowerCase();
  const excluded = areas.find((a) => a.kind === "zona" && !a.include && a.name && text.includes(a.name.toLowerCase()));
  if (excluded) return { ok: false, reason: `No atiende a domicilio en ${excluded.name}.` };
  const byName = areas.find((a) => a.kind === "zona" && a.include && a.name && text.includes(a.name.toLowerCase()));
  if (byName) return { ok: true, area: byName };
  if (point.lat != null && point.lng != null) {
    const byRadius = areas
      .filter((a) => a.kind === "radio" && a.include && a.lat != null && a.lng != null && a.radius_km != null)
      .map((a) => ({ a, d: haversineKm(point.lat!, point.lng!, a.lat!, a.lng!) }))
      .filter((x) => x.d <= Number(x.a.radius_km))
      .sort((x, y) => Number(x.a.extra_fee) - Number(y.a.extra_fee))[0];
    if (byRadius) return { ok: true, area: byRadius.a };
  }
  return { ok: false, reason: "Esa dirección está fuera de sus zonas a domicilio." };
}

export type Quote = { lines: { label: string; amount: number }[]; total: number; fromPrice: boolean };

/** Cotización al instante: servicios elegidos + costo de la zona a domicilio. */
export function buildQuote(services: Service[], selected: string[], extra?: { label: string; amount: number } | null): Quote {
  const chosen = services.filter((s) => selected.includes(s.id));
  const lines = chosen.map((s) => ({ label: `${s.name}${s.sessions > 1 ? ` (${s.sessions} sesiones)` : ""}`, amount: effectivePrice(s) }));
  if (extra && extra.amount > 0) lines.push(extra);
  return { lines, total: lines.reduce((a, l) => a + l.amount, 0), fromPrice: chosen.some((s) => s.price_from) };
}

/** Promedio bayesiano: evita que 1 reseña de 5 gane a 80 de 4.8 (prior 4.0 con peso de 5 reseñas). */
export const bayesScore = (avg: number, count: number, prior = 4, weight = 5) => (weight * prior + avg * count) / (weight + count);

export function slugify(s: string) {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
}

export const money = (n: number) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 }).format(n);

/** URL pública de la foto del perfil (bucket público). */
export const publicPhoto = (path: string | null | undefined) =>
  path ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/public-profiles/${path}` : null;
