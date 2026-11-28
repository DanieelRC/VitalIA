import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BadgeCheck, Car, Clock, Languages, MapPin, Wallet } from "lucide-react";
import { Stars } from "@/components/stars";
import { Badge, Card, fmtDate } from "@/components/ui";
import { MODALITY_LABEL, PAYMENT_LABEL, money, publicPhoto, type Area, type Location, type Modality, type Service } from "@/lib/directory";
import { SITE_URL } from "@/lib/site";
import { freeSlots, type Availability } from "@/lib/slots";
import { SPECIALTY_LABEL, isSpecialty } from "@/lib/specialties";
import { createClient, getSession } from "@/lib/supabase/server";
import { DirectoryMap } from "../directory-map";
import { sendRequest } from "./actions";
import { RequestForm } from "./request-form";

type Profile = {
  profile: { clinic_id: string; slug: string; headline: string | null; bio: string | null; photo_path: string | null; years_experience: number | null; languages: string[]; modalities: Modality[]; payment_methods: (keyof typeof PAYMENT_LABEL)[]; cancellation_policy: string | null; rating_avg: number; rating_count: number };
  clinic: { name: string; nutritionist_name: string | null; license: string | null; specialties: string[] | null };
  locations: Location[]; areas: Area[]; services: Service[]; availability: Availability[];
  reviews: { id: string; rating: number; trato: number | null; claridad: number | null; resultados: number | null; puntualidad: number | null; comment: string | null; reply: string | null; created_at: string; author: string }[];
};

async function load(slug: string) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("public_profile", { p_slug: slug });
  return { supabase, data: data as Profile | null };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const { data } = await load(slug);
  if (!data) return { title: "Nutriólogo no encontrado", robots: { index: false } };
  const name = data.clinic.nutritionist_name ?? data.clinic.name;
  const photo = publicPhoto(data.profile.photo_path);
  return {
    title: `${name} · Nutriólogo${data.locations[0]?.area ? ` en ${data.locations[0].area.split(",")[0]}` : ""}`,
    description: data.profile.headline ?? data.profile.bio?.slice(0, 160) ?? undefined,
    alternates: { canonical: `/nutriologos/${slug}` },
    openGraph: photo ? { images: [photo] } : undefined,
  };
}

export default async function NutritionistProfile({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { supabase, data } = await load(slug);
  if (!data) notFound();
  const { profile: p, clinic: c } = data;
  const name = c.nutritionist_name ?? c.name;
  const photo = publicPhoto(p.photo_path);
  const now = new Date();
  const [{ data: busy }, session] = await Promise.all([
    supabase.rpc("public_busy", { p_clinic: p.clinic_id, p_from: now.toISOString(), p_to: new Date(now.getTime() + 21 * 864e5).toISOString() }),
    getSession(),
  ]);
  const slots = freeSlots(data.availability, (busy ?? []) as { starts_at: string; ends_at: string }[], 21, now);
  const sub = (k: "trato" | "claridad" | "resultados" | "puntualidad") => { const v = data.reviews.map((r) => r[k]).filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const jsonLd = {
    "@context": "https://schema.org", "@type": "MedicalBusiness", name, url: `${SITE_URL}/nutriologos/${slug}`, image: photo ?? undefined,
    description: p.headline ?? undefined, medicalSpecialty: "Nutrition",
    address: data.locations[0] ? { "@type": "PostalAddress", streetAddress: data.locations[0].address, addressCountry: "MX" } : undefined,
    geo: data.locations[0] ? { "@type": "GeoCoordinates", latitude: data.locations[0].lat, longitude: data.locations[0].lng } : undefined,
    aggregateRating: p.rating_count ? { "@type": "AggregateRating", ratingValue: Number(p.rating_avg), reviewCount: p.rating_count, bestRating: 5 } : undefined,
    priceRange: data.services.length ? `${money(Math.min(...data.services.map((s) => Number(s.price))))}+` : undefined,
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="grid content-start gap-5">
          <header className="flex gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {photo ? <img src={photo} alt={`Foto de ${name}`} className="size-24 shrink-0 rounded-3xl object-cover sm:size-32" /> : <div className="size-24 shrink-0 rounded-3xl bg-surface-2 sm:size-32" />}
            <div className="min-w-0">
              <h1 className="font-display text-3xl font-extrabold leading-tight tracking-tight">{name}</h1>
              {p.headline && <p className="mt-1 text-muted">{p.headline}</p>}
              <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                {p.rating_count ? <><Stars n={Number(p.rating_avg)} /><strong>{Number(p.rating_avg).toFixed(1)}</strong><a href="#resenas" className="text-muted underline">{p.rating_count} {p.rating_count === 1 ? "reseña verificada" : "reseñas verificadas"}</a></> : <span className="text-muted">Nuevo en VitalIA</span>}
              </p>
              {c.license && <p className="mt-1 inline-flex items-center gap-1 text-sm text-primary"><BadgeCheck className="size-4" aria-hidden />Cédula profesional {c.license} · <a href="https://www.cedulaprofesional.sep.gob.mx/" target="_blank" rel="noreferrer" className="underline">verificar en la SEP</a></p>}
            </div>
          </header>
          <div className="flex flex-wrap gap-1.5">
            {(c.specialties ?? []).filter(isSpecialty).map((s) => <Badge key={s} tone="info">{SPECIALTY_LABEL[s]}</Badge>)}
            {p.modalities.map((m) => <Badge key={m}>{MODALITY_LABEL[m]}</Badge>)}
          </div>
          {p.bio && <section><h2 className="mb-1 font-display text-xl font-bold">Sobre mí</h2><p className="whitespace-pre-line text-[15px] leading-relaxed">{p.bio}</p></section>}
          <ul className="grid gap-2 text-sm sm:grid-cols-2">
            {p.years_experience != null && <li className="flex items-center gap-2"><Clock className="size-4 text-muted" aria-hidden />{p.years_experience} años de experiencia</li>}
            <li className="flex items-center gap-2"><Languages className="size-4 text-muted" aria-hidden />{p.languages.join(", ")}</li>
            <li className="flex items-center gap-2"><Wallet className="size-4 text-muted" aria-hidden />{p.payment_methods.map((m) => PAYMENT_LABEL[m]).join(", ")}</li>
          </ul>

          {data.locations.length > 0 && (
            <section>
              <h2 className="mb-2 font-display text-xl font-bold">Dónde atiende</h2>
              <DirectoryMap points={data.locations.map((l) => ({ lat: l.lat, lng: l.lng, label: l.label }))} />
              <ul className="mt-2 grid gap-1.5 text-sm">
                {data.locations.map((l) => (
                  <li key={l.id} className="flex items-start gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
                    <span><strong>{l.label}:</strong> {l.address}{l.reference ? ` · ${l.reference}` : ""}{l.parking ? " · " : ""}{l.parking && <Car className="inline size-3.5" aria-label="Estacionamiento" />}{l.accessible ? " · Accesible" : ""}{" "}
                      <a href={`https://www.openstreetmap.org/?mlat=${l.lat}&mlon=${l.lng}#map=17/${l.lat}/${l.lng}`} target="_blank" rel="noreferrer" className="text-primary underline">Cómo llegar</a></span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {data.areas.some((a) => a.include) && (
            <section>
              <h2 className="mb-2 font-display text-xl font-bold">Consultas a domicilio</h2>
              <ul className="flex flex-wrap gap-1.5 text-sm">
                {data.areas.map((a) => <li key={a.id}><Badge tone={a.include ? "primary" : "neutral"}>{a.include ? "" : "No va a "}{a.kind === "radio" ? `${a.radius_km} km alrededor de ${a.name || "su zona"}` : a.name}{Number(a.extra_fee) > 0 ? ` · +${money(Number(a.extra_fee))}` : ""}</Badge></li>)}
              </ul>
            </section>
          )}
          {p.cancellation_policy && <section><h2 className="mb-1 font-display text-xl font-bold">Cancelaciones</h2><p className="text-sm">{p.cancellation_policy}</p></section>}

          <section id="resenas" className="scroll-mt-20">
            <h2 className="mb-2 font-display text-xl font-bold">Reseñas de pacientes</h2>
            {data.reviews.length ? (
              <>
                <dl className="mb-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                  {(["trato", "claridad", "resultados", "puntualidad"] as const).map((k) => { const v = sub(k); return v ? <div key={k} className="rounded-xl bg-surface-2 p-2.5"><dt className="capitalize text-muted">{k}</dt><dd className="font-semibold">{v.toFixed(1)} / 5</dd></div> : null; })}
                </dl>
                <ul className="grid gap-3">
                  {data.reviews.map((r) => (
                    <li key={r.id} className="rounded-2xl border border-border p-4">
                      <div className="flex flex-wrap items-center gap-2 text-sm"><Stars n={r.rating} /><strong>{r.author}</strong><span className="text-muted">· {fmtDate(r.created_at)} · Paciente verificado</span></div>
                      {r.comment && <p className="mt-1.5 text-sm">{r.comment}</p>}
                      {r.reply && <p className="mt-2 rounded-xl bg-surface-2 p-2.5 text-sm"><span className="font-semibold">Respuesta de {name}:</span> {r.reply}</p>}
                    </li>
                  ))}
                </ul>
              </>
            ) : <p className="text-sm text-muted">Aún no tiene reseñas. Solo pueden calificar pacientes con consultas completadas.</p>}
          </section>
        </div>

        <aside id="cotizar" className="scroll-mt-16">
          <Card title="Cotiza y pide tu primera consulta" className="lg:sticky lg:top-20">
            <RequestForm action={sendRequest.bind(null, slug)} modalities={p.modalities} services={data.services} areas={data.areas} locations={data.locations}
              slots={slots} session={!session ? "none" : session.role === "paciente" ? "patient" : "staff"} next={`/nutriologos/${slug}`} />
          </Card>
        </aside>
      </div>
      <a href="#cotizar" className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 flex min-h-12 items-center justify-center rounded-full bg-primary font-bold text-primary-fg shadow-lift lg:hidden">
        Cotizar y pedir consulta
      </a>
      <div className="h-16 lg:hidden" aria-hidden />
    </>
  );
}
