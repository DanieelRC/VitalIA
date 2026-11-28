import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BadgeCheck, MapPin, Star } from "lucide-react";
import { Badge, Empty } from "@/components/ui";
import { MODALITY_LABEL, money, publicPhoto, type Modality } from "@/lib/directory";
import { SPECIALTY_LABEL, isSpecialty } from "@/lib/specialties";
import { createClient } from "@/lib/supabase/server";
import { DirectoryMap } from "./directory-map";
import { SearchBar } from "./search-bar";

export const metadata: Metadata = {
  title: "Encuentra nutriólogo cerca de ti",
  description: "Nutriólogos verificados con calificaciones reales de pacientes. Filtra por especialidad, precio, consultorio, domicilio o en línea, cotiza y agenda tu primera consulta.",
  alternates: { canonical: "/nutriologos" },
};

type Item = {
  clinic_id: string; slug: string; clinic_name: string; nutritionist_name: string | null; headline: string | null; photo_path: string | null;
  specialties: string[] | null; modalities: Modality[]; rating_avg: number; rating_count: number; first_price: number | null;
  distance_km: number | null; home_ok: boolean; areas: string[] | null; has_license: boolean; locations: { lat: number; lng: number; label: string }[] | null;
};
const PAGE = 20;
const num = (v?: string) => (v && Number.isFinite(Number(v)) ? Number(v) : null);

export default async function Directory({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const page = Math.max(1, Number(q.pagina) || 1);
  const supabase = await createClient();
  const { data } = await supabase.rpc("public_directory", {
    p_lat: num(q.lat), p_lng: num(q.lng), p_radius_km: num(q.radio), p_area: q.zona ?? null, p_specialty: q.especialidad ?? null,
    p_modality: q.modalidad ?? null, p_home_here: q.domicilio === "1", p_max_price: num(q.precio), p_min_rating: num(q.calificacion),
    p_gender: q.sexo ?? null, p_card: q.tarjeta === "1", p_language: q.idioma ?? null, p_q: q.q ?? null, p_sort: q.orden ?? "rating",
    p_limit: PAGE, p_offset: (page - 1) * PAGE,
  });
  const res = (data ?? { total: 0, items: [] }) as { total: number; items: Item[] };
  const points = res.items.flatMap((i) => (i.locations ?? []).map((l) => ({ lat: l.lat, lng: l.lng, label: i.nutritionist_name ?? i.clinic_name, href: `/nutriologos/${i.slug}` })));
  const center = num(q.lat) != null ? { lat: num(q.lat)!, lng: num(q.lng)! } : undefined;
  const pageHref = (n: number) => `/nutriologos?${new URLSearchParams({ ...Object.fromEntries(Object.entries(q).filter(([, v]) => v) as [string, string][]), pagina: String(n) })}`;

  return (
    <>
      <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Encuentra tu nutriólogo</h1>
      <p className="mt-1 text-muted">Calificaciones de pacientes verificados, precios claros y tu primera consulta agendada en línea.</p>
      <div className="mt-5"><Suspense><SearchBar /></Suspense></div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section aria-label="Resultados">
          <p className="mb-3 text-sm text-muted" aria-live="polite">{res.total} {res.total === 1 ? "nutriólogo" : "nutriólogos"}{q.zona ? ` cerca de ${q.zona}` : ""}</p>
          {!res.items.length ? (
            <Empty>No encontramos nutriólogos con esos filtros. Quita alguno o busca en línea: muchos atienden por videollamada.</Empty>
          ) : (
            <ul className="grid gap-3">
              {res.items.map((i) => {
                const photo = publicPhoto(i.photo_path);
                return (
                  <li key={i.clinic_id}>
                    <Link href={`/nutriologos/${i.slug}`} className="flex gap-4 rounded-2xl border border-border bg-surface p-4 shadow-soft transition-colors hover:border-primary/50">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {photo ? <img src={photo} alt="" className="size-20 shrink-0 rounded-2xl object-cover sm:size-24" loading="lazy" /> : <div className="size-20 shrink-0 rounded-2xl bg-surface-2 sm:size-24" />}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2">
                          <h2 className="font-display text-lg font-bold leading-tight">{i.nutritionist_name ?? i.clinic_name}</h2>
                          {i.has_license && <span className="inline-flex items-center gap-0.5 text-xs text-primary"><BadgeCheck className="size-3.5" aria-hidden />Cédula</span>}
                        </div>
                        <p className="mt-0.5 flex items-center gap-1 text-sm">
                          <Star className="size-4 fill-current text-[var(--g-cereales)]" aria-hidden />
                          {i.rating_count ? <><strong>{Number(i.rating_avg).toFixed(1)}</strong><span className="text-muted">({i.rating_count} {i.rating_count === 1 ? "reseña" : "reseñas"})</span></> : <span className="text-muted">Nuevo en VitalIA</span>}
                        </p>
                        {i.headline && <p className="mt-1 line-clamp-2 text-sm text-muted">{i.headline}</p>}
                        <div className="mt-2 flex flex-wrap gap-1">
                          {(i.specialties ?? []).filter(isSpecialty).map((s) => <Badge key={s} tone="info">{SPECIALTY_LABEL[s]}</Badge>)}
                          {i.modalities.map((m) => <Badge key={m}>{MODALITY_LABEL[m]}</Badge>)}
                          {i.home_ok && <Badge tone="primary">Va a tu zona</Badge>}
                        </div>
                        <p className="mt-2 flex flex-wrap items-center gap-x-3 text-sm">
                          {i.first_price != null && <span><span className="text-muted">Primera consulta desde </span><strong>{money(Number(i.first_price))}</strong></span>}
                          {i.distance_km != null && <span className="inline-flex items-center gap-1 text-muted"><MapPin className="size-3.5" aria-hidden />{Number(i.distance_km).toLocaleString("es-MX")} km</span>}
                          {!i.distance_km && i.areas?.[0] && <span className="text-muted">{i.areas[0]}</span>}
                        </p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {res.total > PAGE && (
            <nav className="mt-4 flex justify-center gap-2 text-sm" aria-label="Páginas">
              {page > 1 && <Link href={pageHref(page - 1)} className="rounded-full border border-border px-4 py-2 hover:bg-surface-2">Anterior</Link>}
              {page * PAGE < res.total && <Link href={pageHref(page + 1)} className="rounded-full border border-border px-4 py-2 hover:bg-surface-2">Siguiente</Link>}
            </nav>
          )}
        </section>
        <aside className="order-first lg:order-none">
          <div className="lg:sticky lg:top-20"><DirectoryMap points={points} center={center} /></div>
        </aside>
      </div>
    </>
  );
}
