"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/components/form";
import { LANGUAGES, slugify } from "@/lib/directory";
import { createClient, requireRole } from "@/lib/supabase/server";

const PATH = "/consultorio/perfil-publico";
const t = (fd: FormData, k: string, max = 300) => String(fd.get(k) ?? "").trim().slice(0, max) || null;
const n = (fd: FormData, k: string) => { const v = String(fd.get(k) ?? "").trim().replace(",", "."); return v === "" ? null : Number(v); };
const done = (msg: string): FormState => { revalidatePath(PATH); revalidatePath("/nutriologos", "layout"); return { ok: msg }; };
const dbError = (m: string) => m.startsWith("PERFIL_INCOMPLETO:") ? m.split(":")[1] : /slug|unique/i.test(m) ? "Esa dirección web ya está en uso: elige otra." : m;

export async function saveProfile(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireRole("nutriologo");
  const supabase = await createClient();
  const slug = slugify(String(fd.get("slug") ?? ""));
  if (slug && slug.length < 3) return { error: "La dirección web debe tener al menos 3 letras." };
  const modalities = fd.getAll("modalities").map(String).filter((m) => ["consultorio", "domicilio", "en_linea"].includes(m));
  if (!modalities.length) return { error: "Elige al menos una modalidad de consulta." };
  let photo_path: string | undefined;
  const photo = fd.get("photo");
  if (photo instanceof File && photo.size > 0) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(photo.type) || photo.size > 3e6) return { error: "Foto JPG, PNG o WebP de máximo 3 MB." };
    photo_path = `${s.clinicId}/foto-${Date.now()}.${photo.type.split("/")[1]}`;
    const up = await supabase.storage.from("public-profiles").upload(photo_path, photo, { contentType: photo.type, upsert: true });
    if (up.error) return { error: up.error.message };
  }
  const row = {
    clinic_id: s.clinicId!, slug: slug || null, headline: t(fd, "headline", 120), bio: t(fd, "bio", 2000),
    years_experience: n(fd, "years_experience"), modalities,
    languages: fd.getAll("languages").map(String).filter((l) => (LANGUAGES as readonly string[]).includes(l)),
    gender: (["mujer", "hombre", "otro"].includes(String(fd.get("gender"))) ? String(fd.get("gender")) : null),
    payment_methods: fd.getAll("payment_methods").map(String).filter((m) => ["efectivo", "tarjeta", "transferencia"].includes(m)),
    cancellation_policy: t(fd, "cancellation_policy", 600), published: fd.get("published") === "on",
    ...(photo_path ? { photo_path } : {}),
  };
  if (!row.languages.length) row.languages = ["español"];
  const { error } = await supabase.from("clinic_profiles").upsert(row, { onConflict: "clinic_id" });
  if (error) return { error: dbError(error.message) };
  return done(row.published ? "Perfil publicado: ya apareces en el directorio." : "Perfil guardado (sin publicar).");
}

export async function addLocation(_: FormState, fd: FormData): Promise<FormState> {
  await requireRole("nutriologo");
  const lat = n(fd, "lat"), lng = n(fd, "lng");
  if (lat == null || lng == null) return { error: "Busca la dirección y elige un resultado (o toca el mapa) para ubicarla." };
  const supabase = await createClient();
  const { error } = await supabase.from("clinic_locations").insert({
    label: t(fd, "label", 80) ?? "Consultorio", address: t(fd, "address") ?? "", area: t(fd, "area", 120), lat, lng,
    reference: t(fd, "reference"), parking: fd.get("parking") === "on", accessible: fd.get("accessible") === "on",
  });
  return error ? { error: error.message } : done("Sede agregada.");
}

export async function addArea(_: FormState, fd: FormData): Promise<FormState> {
  await requireRole("nutriologo");
  const kind = fd.get("kind") === "radio" ? "radio" : "zona";
  const row = {
    kind, include: fd.get("include") !== "no", name: t(fd, "name", 120), lat: n(fd, "lat"), lng: n(fd, "lng"), radius_km: n(fd, "radius_km"),
    extra_fee: n(fd, "extra_fee") ?? 0, min_notice_hours: n(fd, "min_notice_hours") ?? 24, notes: t(fd, "notes"),
    days: fd.getAll("days").map(Number).filter((d) => d >= 0 && d <= 6),
  };
  if (kind === "radio" && (row.lat == null || row.radius_km == null)) return { error: "Elige el punto central y los kilómetros." };
  if (kind === "zona" && !row.name) return { error: "Escribe la colonia, alcaldía o municipio." };
  if (!row.days.length) (row as { days: number[] | null }).days = null;
  const supabase = await createClient();
  const { error } = await supabase.from("clinic_service_areas").insert(row);
  return error ? { error: error.message } : done(row.include ? "Zona agregada." : "Exclusión agregada.");
}

const serviceSchema = z.object({
  name: z.string().trim().min(2, "Nombre del servicio").max(100), description: z.string().trim().max(500).optional(),
  modality: z.enum(["consultorio", "domicilio", "en_linea"]), duration_min: z.coerce.number().int().min(10).max(480),
  price: z.coerce.number().min(0).max(999999), sessions: z.coerce.number().int().min(1).max(52).default(1),
  promo_price: z.union([z.literal(""), z.coerce.number().min(0)]).optional(), promo_until: z.string().optional(),
});

export async function addService(_: FormState, fd: FormData): Promise<FormState> {
  await requireRole("nutriologo");
  const p = serviceSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  const d = p.data;
  const supabase = await createClient();
  const { error } = await supabase.from("clinic_services").insert({
    ...d, description: d.description || null, promo_price: d.promo_price === "" || d.promo_price == null ? null : d.promo_price,
    promo_until: d.promo_until || null, price_from: fd.get("price_from") === "on", is_first: fd.get("is_first") === "on",
  });
  return error ? { error: error.message } : done("Servicio agregado.");
}

export async function removeItem(table: "clinic_locations" | "clinic_service_areas" | "clinic_services", id: string) {
  await requireRole("nutriologo");
  const supabase = await createClient();
  await supabase.from(table).delete().eq("id", id);
  revalidatePath(PATH);
}

export async function replyReview(id: string, _: FormState, fd: FormData): Promise<FormState> {
  await requireRole("nutriologo");
  const supabase = await createClient();
  const { data } = await supabase.rpc("reply_review", { p_id: id, p_reply: String(fd.get("reply") ?? "") });
  return data ? done("Respuesta publicada.") : { error: "No se pudo responder." };
}

export async function reportReview(id: string, _: FormState, fd: FormData): Promise<FormState> {
  await requireRole("nutriologo");
  const reason = String(fd.get("reason") ?? "").trim();
  if (reason.length < 5) return { error: "Explica brevemente el motivo del reporte." };
  const supabase = await createClient();
  const { data } = await supabase.rpc("report_review", { p_id: id, p_reason: reason });
  return data ? done("Reseña reportada: la revisará el equipo de VitalIA.") : { error: "No se pudo reportar." };
}
