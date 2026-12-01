// Verificación local de los cálculos guardados: aislados por consultorio y sin ligar pacientes de otro consultorio.
import { createClient } from "@supabase/supabase-js";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL, ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!/localhost|127\.0\.0\.1/.test(URL_)) throw new Error("Solo para Supabase local.");
const admin = createClient(URL_, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const log = (n, ok, extra = "") => { console.log(`${ok ? "✔" : "✘"} ${n} ${extra}`); if (!ok) process.exitCode = 1; };

// Consultorio A: la cuenta de desarrollo. Consultorio B: uno nuevo con su propio paciente.
const a = createClient(URL_, ANON, { auth: { persistSession: false } });
await a.auth.signInWithPassword({ email: process.env.DEV_ADMIN_EMAIL, password: process.env.DEV_ADMIN_PASSWORD });
const email = `qa-calc-${Date.now()}@example.test`, pass = `Qa-${Date.now()}x1`;
const { data: u } = await admin.auth.admin.createUser({ email, password: pass, email_confirm: true });
const { data: clinicB } = await admin.rpc("create_clinic", { p_owner: u.user.id, p_name: "Consultorio QA B", p_owner_name: "QA B", p_plan: "p5", p_trial_days: 7 });
const { data: pB } = await admin.from("patients").insert({ full_name: "Paciente QA B", email: `qa-b-${Date.now()}@example.test`, clinic_id: clinicB }).select("id").single();
const b = createClient(URL_, ANON, { auth: { persistSession: false } });
await b.auth.signInWithPassword({ email, password: pass });

const own = await a.from("calculations").insert({ kind: "energia", title: "QA A", inputs: { w: 70 }, results: {} }).select("id, clinic_id").single();
log("El nutriólogo guarda un cálculo sin paciente", !own.error, own.error?.message ?? "");
const foreign = await a.from("calculations").insert({ kind: "energia", title: "QA ajeno", patient_id: pB.id, inputs: {}, results: {} });
log("No puede ligarlo a un paciente de otro consultorio", !!foreign.error);
const { data: seenByB } = await b.from("calculations").select("id").eq("id", own.data.id);
log("Otro consultorio no lo ve", (seenByB ?? []).length === 0);
const upd = await b.from("calculations").update({ title: "hack" }).eq("id", own.data.id).select("id");
log("Otro consultorio no lo modifica", (upd.data ?? []).length === 0);
const anon = createClient(URL_, ANON, { auth: { persistSession: false } });
const { data: seenAnon } = await anon.from("calculations").select("id");
log("Un visitante no ve cálculos", (seenAnon ?? []).length === 0);

await admin.from("calculations").delete().eq("id", own.data.id);
await admin.from("patients").delete().eq("clinic_id", clinicB);
await admin.from("clinics").delete().eq("id", clinicB);
await admin.auth.admin.deleteUser(u.user.id);
