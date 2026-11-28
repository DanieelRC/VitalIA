// Verificación local de extremo a extremo del directorio: publicar perfil → buscar (anónimo) → solicitud de paciente
// libre → aceptar (vínculo + cita) → reseña verificada → promedio → terminar vínculo. Solo contra Supabase local.
import { createClient } from "@supabase/supabase-js";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL, ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!/localhost|127\.0\.0\.1/.test(URL_)) throw new Error("Solo para Supabase local.");
const admin = createClient(URL_, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const client = () => createClient(URL_, ANON, { auth: { persistSession: false } });
const log = (n, ok, extra = "") => { console.log(`${ok ? "✔" : "✘"} ${n} ${extra}`); if (!ok) process.exitCode = 1; };

// Nutriólogo
const nutri = client();
await nutri.auth.signInWithPassword({ email: process.env.DEV_ADMIN_EMAIL, password: process.env.DEV_ADMIN_PASSWORD });
const { data: me } = await nutri.from("profiles").select("clinic_id").single();
const clinic = me.clinic_id;
await nutri.from("clinic_services").delete().eq("clinic_id", clinic);
await nutri.from("clinic_locations").delete().eq("clinic_id", clinic);
const early = await nutri.from("clinic_profiles").upsert({ clinic_id: clinic, slug: "qa-nutri", bio: "Nutrióloga de prueba", published: true, modalities: ["consultorio"] });
log("No publica sin servicio ni sede", !!early.error && /PERFIL_INCOMPLETO/.test(early.error.message));
const { data: svc } = await nutri.from("clinic_services").insert({ name: "Primera consulta", modality: "consultorio", price: 700, is_first: true }).select("id").single();
await nutri.from("clinic_locations").insert({ address: "Av. Universidad 1000", area: "Del Valle, Benito Juárez", lat: 19.37, lng: -99.17 });
const pub = await nutri.from("clinic_profiles").upsert({ clinic_id: clinic, slug: "qa-nutri", bio: "Nutrióloga de prueba", published: true, modalities: ["consultorio"] });
log("Publica el perfil completo", !pub.error, pub.error?.message ?? "");

// Visitante anónimo
const anon = client();
const { data: dir } = await anon.rpc("public_directory", { p_lat: 19.38, p_lng: -99.17, p_radius_km: 5 });
log("El visitante lo encuentra cerca", dir.items.some((i) => i.slug === "qa-nutri"), `(${dir.total} resultado/s, ${dir.items[0]?.distance_km} km)`);
const far = await anon.rpc("public_directory", { p_lat: 20.67, p_lng: -103.35, p_radius_km: 5 });
log("No aparece fuera del radio", !far.data.items.some((i) => i.slug === "qa-nutri"));
const { data: prof } = await anon.rpc("public_profile", { p_slug: "qa-nutri" });
log("Perfil público sin datos de pacientes", !!prof && !JSON.stringify(prof).includes("@"));
const leak = await anon.from("consult_requests").select("id");
log("El visitante no lee solicitudes", (leak.data ?? []).length === 0);

// Paciente libre (cuenta nueva sin consultorio)
const email = `qa-libre-${Date.now()}@example.test`, pass = `Qa-${Date.now()}x1`;
const { data: u } = await admin.auth.admin.createUser({ email, password: pass, email_confirm: true, user_metadata: { full_name: "Laura Prueba" } });
const pat = client();
await pat.auth.signInWithPassword({ email, password: pass });
const ins = await pat.from("consult_requests").insert({ clinic_id: clinic, modality: "consultorio", service_ids: [svc.id], quote_total: 700, patient_name: "Laura Prueba" }).select("id").single();
log("El paciente libre envía su solicitud", !ins.error, ins.error?.message ?? "");
const dup = await pat.from("consult_requests").insert({ clinic_id: clinic, modality: "consultorio", quote_total: 700, patient_name: "Laura Prueba" });
log("No puede abrir dos con el mismo nutriólogo", !!dup.error);

// Aceptar
const start = new Date(Date.now() + 3 * 864e5); start.setUTCHours(17, 0, 0, 0);
const acc = await nutri.rpc("accept_request", { p_id: ins.data.id, p_price: 650, p_start: start.toISOString(), p_minutes: 60, p_reply: "¡Bienvenida!" });
log("El nutriólogo acepta: crea expediente y cita", !acc.error && !!acc.data, acc.error?.message ?? "");
const { data: myPatient } = await pat.from("my_patient").select("id").maybeSingle();
log("El paciente queda vinculado (portal)", myPatient?.id === acc.data);

// Reseña: aún no puede; con una cita completada hace 40 días sí
const early2 = await pat.from("reviews").insert({ clinic_id: clinic, rating: 5 });
log("No puede calificar antes de tiempo", !!early2.error);
const past = new Date(Date.now() - 40 * 864e5);
await admin.from("appointments").insert({ clinic_id: clinic, patient_id: acc.data, starts_at: past.toISOString(), ends_at: new Date(past.getTime() + 3600e3).toISOString(), status: "completada" });
const rev = await pat.from("reviews").insert({ clinic_id: clinic, rating: 4, trato: 5, comment: "Muy clara" });
log("Califica tras consulta completada y 30 días", !rev.error, rev.error?.message ?? "");
const hack = await pat.from("reviews").update({ reply: "yo mismo", status: "publicada" }).eq("clinic_id", clinic).select("reply").single();
log("No puede escribir la respuesta del nutriólogo", hack.data?.reply == null);
const { data: rated } = await anon.rpc("public_profile", { p_slug: "qa-nutri" });
log("Promedio y autor abreviado públicos", rated.profile.rating_count === 1 && rated.reviews[0].author === "Laura P.", `(${rated.profile.rating_avg}, ${rated.reviews[0]?.author})`);

// Terminar vínculo
const end = await pat.rpc("end_my_link");
const { data: after } = await pat.from("my_patient").select("id").maybeSingle();
log("Termina el vínculo; el expediente se queda", end.data === true && !after);
const { data: kept } = await admin.from("patients").select("id, user_id, former_email").eq("id", acc.data).single();
log("Expediente conservado sin cuenta", kept && kept.user_id === null && kept.former_email === email);
const { data: targets } = await pat.rpc("my_review_targets");
log("Su reseña sigue disponible tras cambiar de nutriólogo", targets.some((t) => t.review?.rating === 4));

// Limpieza
await admin.from("reviews").delete().eq("clinic_id", clinic);
await admin.from("patients").delete().eq("id", acc.data);
await admin.auth.admin.deleteUser(u.user.id);
await nutri.from("clinic_profiles").update({ published: false }).eq("clinic_id", clinic);
