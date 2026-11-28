"use server";
import { z } from "zod";
import type { FormState } from "@/components/form";
import { buildQuote, matchArea, type Area, type Service } from "@/lib/directory";
import { createClient, getSession } from "@/lib/supabase/server";

const schema = z.object({
  modality: z.enum(["consultorio", "domicilio", "en_linea"]),
  services: z.array(z.uuid()).min(1, "Elige al menos un servicio").max(10),
  location_id: z.uuid().optional().or(z.literal("")),
  address: z.string().trim().max(300).optional(),
  area: z.string().trim().max(120).optional(),
  lat: z.coerce.number().min(-90).max(90).optional().or(z.literal("")),
  lng: z.coerce.number().min(-180).max(180).optional().or(z.literal("")),
  slot: z.string().max(40).optional(),
  patient_name: z.string().trim().min(2, "Escribe tu nombre").max(120),
  phone: z.string().trim().max(30).optional(),
  age: z.coerce.number().int().min(0).max(120).optional().or(z.literal("")),
  goal: z.string().trim().max(300).optional(),
  message: z.string().trim().max(1000).optional(),
  consent: z.literal("on", "Debes aceptar compartir estos datos con el nutriólogo"),
});

/** Envía la solicitud con la cotización recalculada en el servidor (precios y zonas vienen de la base, no del navegador). */
export async function sendRequest(slug: string, _: FormState, fd: FormData): Promise<FormState> {
  const s = await getSession();
  if (!s) return { error: "Inicia sesión o crea tu cuenta gratis para enviar la solicitud." };
  if (s.role !== "paciente") return { error: "Las solicitudes se envían desde una cuenta de paciente." };
  const p = schema.safeParse({ ...Object.fromEntries(fd), services: fd.getAll("services").map(String) });
  if (!p.success) return { error: p.error.issues[0].message };
  const d = p.data;

  const supabase = await createClient();
  const { data: prof } = await supabase.rpc("public_profile", { p_slug: slug });
  if (!prof) return { error: "Este perfil ya no está disponible." };
  const pp = prof as { profile: { clinic_id: string; modalities: string[] }; services: Service[]; areas: Area[]; locations: { id: string }[] };
  if (!pp.profile.modalities.includes(d.modality)) return { error: "Esa modalidad no está disponible." };
  const services = pp.services.filter((x) => x.modality === d.modality);
  if (!d.services.every((id) => services.some((x) => x.id === id))) return { error: "Elige servicios de la modalidad seleccionada." };

  let extra: { label: string; amount: number } | null = null;
  if (d.modality === "domicilio") {
    if (!d.address || (d.lat === "" || d.lat == null) && !d.area) return { error: "Busca tu dirección para confirmar que hay servicio a domicilio." };
    const m = matchArea(pp.areas, { lat: d.lat === "" ? null : d.lat, lng: d.lng === "" ? null : d.lng, area: d.area });
    if (!m.ok) return { error: m.reason };
    if (Number(m.area.extra_fee) > 0) extra = { label: `Traslado a domicilio (${m.area.name ?? "zona"})`, amount: Number(m.area.extra_fee) };
  }
  const quote = buildQuote(services, d.services, extra);
  const preferred = d.slot && !Number.isNaN(Date.parse(d.slot)) && Date.parse(d.slot) > Date.now() ? new Date(d.slot).toISOString() : null;

  const { error } = await supabase.from("consult_requests").insert({
    clinic_id: pp.profile.clinic_id, modality: d.modality, service_ids: d.services,
    location_id: d.modality === "consultorio" && d.location_id && pp.locations.some((l) => l.id === d.location_id) ? d.location_id : null,
    address: d.modality === "domicilio" ? d.address : null, area: d.area || null, preferred_start: preferred,
    quote, quote_total: quote.total, patient_name: d.patient_name, phone: d.phone || null, age: d.age === "" ? null : d.age ?? null,
    goal: d.goal || null, message: d.message || null,
  });
  if (error) {
    if (error.message.includes("SOLICITUD_ABIERTA")) return { error: "Ya tienes una solicitud abierta con este nutriólogo. Revísala en Mi cuenta." };
    if (error.message.includes("SOLICITUD_LIMITE")) return { error: "Llegaste al límite de solicitudes por hoy. Intenta mañana." };
    return { error: "No se pudo enviar la solicitud. Intenta de nuevo." };
  }
  return { ok: "¡Solicitud enviada! Te avisaremos cuando el nutriólogo responda. Puedes verla en Mi cuenta." };
}
