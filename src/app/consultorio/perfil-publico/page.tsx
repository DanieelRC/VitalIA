import Link from "next/link";
import { ExternalLink, Star } from "lucide-react";
import { ActionForm, ConfirmButton, SubmitButton } from "@/components/form";
import { Alert, Badge, Card, Empty, Field, fmtDate, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { LANGUAGES, MODALITY_LABEL, PAYMENT_LABEL, money, publicPhoto, slugify, type Area, type Location, type Service } from "@/lib/directory";
import { SPECIALTY_LABEL, isSpecialty } from "@/lib/specialties";
import { Stars } from "@/components/stars";
import { createClient, requireRole } from "@/lib/supabase/server";
import { addArea, addLocation, addService, removeItem, replyReview, reportReview, saveProfile } from "./actions";
import { AreaForm, LocationForm } from "./geo-forms";

export const metadata = { title: "Perfil público" };

type Review = { id: string; rating: number; comment: string | null; reply: string | null; status: string; created_at: string };

export default async function PerfilPublico() {
  await requireRole("nutriologo");
  const supabase = await createClient();
  const [{ data: prof }, { data: settings }, { data: locs }, { data: areas }, { data: services }, { data: reviews }] = await Promise.all([
    supabase.from("clinic_profiles").select("*").maybeSingle(),
    supabase.from("clinic_settings").select("name, nutritionist_name, license, specialties").maybeSingle(),
    supabase.from("clinic_locations").select("*").order("created_at"),
    supabase.from("clinic_service_areas").select("*").order("include", { ascending: false }),
    supabase.from("clinic_services").select("*").order("sort").order("price"),
    supabase.from("reviews").select("id, rating, comment, reply, status, created_at").order("created_at", { ascending: false }),
  ]);
  const p = prof ?? { published: false, slug: null, headline: null, bio: null, photo_path: null, years_experience: null, languages: ["español"], modalities: ["consultorio"], gender: null, payment_methods: ["efectivo"], cancellation_policy: null, rating_avg: 0, rating_count: 0 };
  const L = (locs ?? []) as Location[], A = (areas ?? []) as Area[], S = (services ?? []) as Service[], R = (reviews ?? []) as Review[];
  const photo = publicPhoto(p.photo_path);
  const checklist = [
    ["Dirección web y presentación", !!(p.slug && p.bio)],
    ["Foto", !!p.photo_path],
    ["Cédula profesional (en Ajustes)", !!settings?.license],
    ["Especialidad (en Ajustes)", !!settings?.specialties?.length],
    ["Al menos un servicio con precio", S.some((s) => s.active !== false)],
    ["Sede o zona a domicilio", L.length > 0 || A.some((a) => a.include) || p.modalities.includes("en_linea")],
  ] as const;

  return (
    <>
      <PageHeader title="Perfil público" subtitle="Tu ficha en el directorio de VitalIA: pacientes de tu zona te encuentran, cotizan y te piden su primera consulta."
        actions={p.published && p.slug ? <Link href={`/nutriologos/${p.slug}`} target="_blank" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">Ver como paciente<ExternalLink className="size-4" /></Link> : undefined} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid content-start gap-4">
          <Card title="Presentación">
            <ActionForm action={saveProfile} className="grid gap-3">
              <div className="flex items-center gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {photo ? <img src={photo} alt="" className="size-20 rounded-2xl object-cover" /> : <div className="grid size-20 place-items-center rounded-2xl bg-surface-2 text-xs text-muted">Sin foto</div>}
                <Field label="Foto profesional (JPG, PNG o WebP)" className="flex-1"><Input type="file" name="photo" accept="image/jpeg,image/png,image/webp" className="py-2" /></Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Dirección web" hint={`vitalia…/nutriologos/${p.slug ?? slugify(settings?.nutritionist_name ?? settings?.name ?? "tu-nombre")}`}>
                  <Input name="slug" defaultValue={p.slug ?? slugify(settings?.nutritionist_name ?? settings?.name ?? "")} required minLength={3} />
                </Field>
                <Field label="Frase corta" hint="Ej. Nutrición deportiva y control de peso en Coyoacán"><Input name="headline" defaultValue={p.headline ?? ""} maxLength={120} /></Field>
              </div>
              <Field label="Sobre ti" hint="Formación, enfoque y a quién atiendes. Sin datos de pacientes."><Textarea name="bio" rows={5} defaultValue={p.bio ?? ""} maxLength={2000} required /></Field>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Años de experiencia"><Input name="years_experience" inputMode="numeric" defaultValue={p.years_experience ?? ""} /></Field>
                <Field label="Sexo (filtro opcional)"><Select name="gender" defaultValue={p.gender ?? ""}><option value="">Prefiero no indicarlo</option><option value="mujer">Mujer</option><option value="hombre">Hombre</option><option value="otro">Otro</option></Select></Field>
              </div>
              <Checks name="modalities" legend="Modalidades" options={MODALITY_LABEL} checked={p.modalities} />
              <Checks name="payment_methods" legend="Formas de pago" options={PAYMENT_LABEL} checked={p.payment_methods} />
              <Checks name="languages" legend="Idiomas" options={Object.fromEntries(LANGUAGES.map((l) => [l, l[0].toUpperCase() + l.slice(1)]))} checked={p.languages} />
              <Field label="Política de cancelación"><Textarea name="cancellation_policy" rows={2} defaultValue={p.cancellation_policy ?? ""} placeholder="Cancela sin costo hasta 24 h antes…" /></Field>
              <label className="flex items-start gap-3 rounded-xl border border-border p-3 has-[:checked]:border-primary has-[:checked]:bg-primary-soft">
                <input type="checkbox" name="published" defaultChecked={p.published} className="mt-1" />
                <span className="text-sm"><strong className="block">Publicar en el directorio</strong>Acepto que mi nombre, foto, cédula, especialidades, precios, sedes y reseñas sean públicos en VitalIA.</span>
              </label>
              <div><SubmitButton>Guardar perfil</SubmitButton></div>
            </ActionForm>
          </Card>

          <Card title="Servicios y precios">
            {S.length ? (
              <ul className="mb-4 grid gap-2">
                {S.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm">
                    <span><strong>{s.name}</strong> · {MODALITY_LABEL[s.modality]} · {s.duration_min} min{s.sessions > 1 ? ` · ${s.sessions} sesiones` : ""} {s.is_first && <Badge tone="primary">Primera consulta</Badge>}</span>
                    <span className="flex items-center gap-3">
                      <span className="tabular font-semibold">{s.price_from ? "desde " : ""}{money(Number(s.price))}{s.promo_price != null && s.promo_until ? ` → ${money(Number(s.promo_price))} hasta ${fmtDate(s.promo_until)}` : ""}</span>
                      <form action={async () => { "use server"; await removeItem("clinic_services", s.id); }}><ConfirmButton message="¿Quitar este servicio?">Quitar</ConfirmButton></form>
                    </span>
                  </li>
                ))}
              </ul>
            ) : <p className="mb-3 text-sm text-muted">Agrega al menos tu primera consulta: los pacientes ven el precio y arman su cotización al instante.</p>}
            <ActionForm action={addService} resetOnOk className="grid gap-3 sm:grid-cols-3">
              <Field label="Servicio"><Input name="name" placeholder="Primera consulta" required /></Field>
              <Field label="Modalidad"><Select name="modality">{Object.entries(MODALITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
              <Field label="Duración (min)"><Input name="duration_min" inputMode="numeric" defaultValue="60" /></Field>
              <Field label="Precio ($)"><Input name="price" inputMode="decimal" required /></Field>
              <Field label="Sesiones del paquete"><Input name="sessions" inputMode="numeric" defaultValue="1" /></Field>
              <Field label="Descripción"><Input name="description" placeholder="Incluye plan y antropometría" /></Field>
              <Field label="Precio de promoción"><Input name="promo_price" inputMode="decimal" /></Field>
              <Field label="Promoción hasta"><Input name="promo_until" type="date" /></Field>
              <div className="flex flex-col justify-end gap-1.5 text-sm">
                <label className="flex items-center gap-2"><input type="checkbox" name="is_first" />Es la primera consulta</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="price_from" />Precio «desde»</label>
              </div>
              <div className="sm:col-span-3"><SubmitButton size="sm">Agregar servicio</SubmitButton></div>
            </ActionForm>
          </Card>

          <Card title="Sedes (consultorio)">
            {L.map((l) => (
              <div key={l.id} className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm">
                <span><strong>{l.label}</strong> · {l.address}{l.area ? ` · ${l.area}` : ""}</span>
                <form action={async () => { "use server"; await removeItem("clinic_locations", l.id); }}><ConfirmButton message="¿Quitar esta sede?">Quitar</ConfirmButton></form>
              </div>
            ))}
            <LocationForm action={addLocation} />
          </Card>

          <Card title="Zonas a domicilio">
            <p className="mb-3 text-sm text-muted">Combina radios en km con colonias o alcaldías. Las exclusiones («no voy a…») siempre ganan. Cada zona puede tener su costo de traslado, días y anticipación.</p>
            {A.map((a) => (
              <div key={a.id} className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm">
                <span>
                  <Badge tone={a.include ? "primary" : "danger"}>{a.include ? "Voy" : "No voy"}</Badge>{" "}
                  {a.kind === "radio" ? `${a.radius_km} km alrededor de ${a.name || "un punto"}` : a.name}
                  {Number(a.extra_fee) > 0 ? ` · +${money(Number(a.extra_fee))}` : ""}{a.days?.length ? ` · ${a.days.map((d) => ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"][d]).join(", ")}` : ""} · {a.min_notice_hours} h de anticipación
                </span>
                <form action={async () => { "use server"; await removeItem("clinic_service_areas", a.id); }}><ConfirmButton message="¿Quitar esta zona?">Quitar</ConfirmButton></form>
              </div>
            ))}
            <AreaForm action={addArea} />
          </Card>

          <Card title={`Reseñas (${R.length})`}>
            <div id="resenas" className="-mt-20 pt-20" />
            {R.length ? (
              <ul className="grid gap-3">
                {R.map((r) => (
                  <li key={r.id} className="rounded-xl border border-border p-3">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <Stars n={r.rating} /><span className="text-muted">{fmtDate(r.created_at)}</span>
                      {r.status !== "publicada" && <Badge tone="warn">{r.status === "reportada" ? "Reportada: en revisión" : "Oculta por moderación"}</Badge>}
                    </div>
                    {r.comment && <p className="mt-1.5 text-sm">{r.comment}</p>}
                    <ActionForm action={replyReview.bind(null, r.id)} className="mt-2 grid gap-2">
                      <Textarea name="reply" rows={2} defaultValue={r.reply ?? ""} placeholder="Responde en público con amabilidad (sin datos clínicos)" aria-label="Respuesta" />
                      <div><SubmitButton size="sm" variant="secondary">{r.reply ? "Actualizar respuesta" : "Responder"}</SubmitButton></div>
                    </ActionForm>
                    {r.status === "publicada" && (
                      <details className="mt-2 text-sm">
                        <summary className="cursor-pointer text-muted">Reportar por lenguaje ofensivo o datos personales</summary>
                        <ActionForm action={reportReview.bind(null, r.id)} className="mt-2 flex gap-2"><Input name="reason" placeholder="Motivo" /><SubmitButton size="sm" variant="ghost">Reportar</SubmitButton></ActionForm>
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            ) : <Empty>Aún no tienes reseñas. Tus pacientes pueden calificarte después de su primera consulta completada y 30 días de seguimiento.</Empty>}
          </Card>
        </div>

        <aside className="grid content-start gap-4 lg:sticky lg:top-4">
          <Card title="Antes de publicar">
            <ul className="grid gap-1.5 text-sm">
              {checklist.map(([label, ok]) => <li key={label} className="flex items-center gap-2"><span className={ok ? "text-primary" : "text-muted"} aria-hidden>{ok ? "✓" : "○"}</span><span className={ok ? "" : "text-muted"}>{label}</span><span className="sr-only">{ok ? "listo" : "pendiente"}</span></li>)}
            </ul>
          </Card>
          <Card title="Vista previa">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {photo ? <img src={photo} alt="" className="size-14 rounded-xl object-cover" /> : <div className="size-14 rounded-xl bg-surface-2" />}
              <div className="min-w-0">
                <p className="truncate font-semibold">{settings?.nutritionist_name ?? settings?.name}</p>
                <p className="flex items-center gap-1 text-sm text-muted"><Star className="size-3.5 fill-current text-[var(--g-cereales)]" />{p.rating_count ? `${Number(p.rating_avg).toFixed(1)} (${p.rating_count})` : "Nuevo"}</p>
              </div>
            </div>
            {p.headline && <p className="mt-2 text-sm">{p.headline}</p>}
            <p className="mt-2 flex flex-wrap gap-1">{((settings?.specialties ?? []) as string[]).filter(isSpecialty).map((s) => <Badge key={s} tone="info">{SPECIALTY_LABEL[s]}</Badge>)}</p>
            {!p.published && <div className="mt-3"><Alert tone="info">Tu perfil no es visible hasta que lo publiques.</Alert></div>}
          </Card>
        </aside>
      </div>
    </>
  );
}

function Checks({ name, legend, options, checked }: { name: string; legend: string; options: Record<string, string>; checked: string[] }) {
  return (
    <fieldset className="flex flex-wrap gap-2 text-sm">
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      {Object.entries(options).map(([k, v]) => (
        <label key={k} className="flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-border px-3 has-[:checked]:border-primary has-[:checked]:bg-primary-soft">
          <input type="checkbox" name={name} value={k} defaultChecked={checked.includes(k)} className="size-3.5" />{v}
        </label>
      ))}
    </fieldset>
  );
}
