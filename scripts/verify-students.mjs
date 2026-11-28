// Verificación local del plan Estudiante: solo casos ficticios, sin cuentas vinculadas, sin directorio y sin plan para profesionales.
import { createClient } from "@supabase/supabase-js";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL, ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!/localhost|127\.0\.0\.1/.test(URL_)) throw new Error("Solo para Supabase local.");
const admin = createClient(URL_, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const log = (n, ok, extra = "") => { console.log(`${ok ? "✔" : "✘"} ${n} ${extra}`); if (!ok) process.exitCode = 1; };

const email = `qa-estudiante-${Date.now()}@example.test`, pass = `Qa-${Date.now()}x1`;
const { data: u } = await admin.auth.admin.createUser({ email, password: pass, email_confirm: true });
const { data: clinicId } = await admin.rpc("create_clinic", { p_owner: u.user.id, p_name: "Estudio QA", p_owner_name: "Estudiante QA", p_plan: "estudiante", p_trial_days: 7 });
await admin.from("clinics").update({ kind: "estudiante", student_status: "pendiente" }).eq("id", clinicId);

const st = createClient(URL_, ANON, { auth: { persistSession: false } });
await st.auth.signInWithPassword({ email, password: pass });
const { data: kind } = await st.rpc("my_clinic_kind");
log("Se reconoce como cuenta de estudiante", kind?.kind === "estudiante" && kind.student_status === "pendiente");
const ins = await st.from("patients").insert({ full_name: "Caso QA", email: `caso+${Date.now()}@vitalia.invalid` }).select("id, is_case").single();
log("Sus pacientes se marcan como casos ficticios", ins.data?.is_case === true, ins.error?.message ?? "");
const linked = await admin.from("patients").update({ user_id: u.user.id }).eq("id", ins.data.id);
log("Un caso no puede vincularse a una cuenta", !!linked.error);
await st.from("clinic_services").insert({ name: "Consulta", modality: "consultorio", price: 100 });
await st.from("clinic_locations").insert({ address: "x", lat: 19.4, lng: -99.1 });
const pub = await st.from("clinic_profiles").upsert({ clinic_id: clinicId, slug: `qa-est-${Date.now()}`, bio: "x", published: true, modalities: ["consultorio"] });
log("No puede publicarse en el directorio", !!pub.error && /estudiante/.test(pub.error.message));

const nutri = createClient(URL_, ANON, { auth: { persistSession: false } });
await nutri.auth.signInWithPassword({ email: process.env.DEV_ADMIN_EMAIL, password: process.env.DEV_ADMIN_PASSWORD });
const { data: choose } = await nutri.rpc("choose_plan", { p_code: "estudiante" });
log("Un consultorio profesional no puede elegir el plan Estudiante", choose?.ok === false);

await admin.from("patients").delete().eq("clinic_id", clinicId);
await admin.from("clinics").delete().eq("id", clinicId);
await admin.auth.admin.deleteUser(u.user.id);
