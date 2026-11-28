// Verificación local: especialidades del consultorio, perfil por paciente y medidas nuevas (longitudes y tomas ISAK) con RLS.
import { createClient } from "@supabase/supabase-js";

const c = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const { error: e1 } = await c.auth.signInWithPassword({ email: process.env.DEV_ADMIN_EMAIL, password: process.env.DEV_ADMIN_PASSWORD });
if (e1) throw e1;
const log = (n, ok, extra = "") => console.log(`${ok ? "✔" : "✘"} ${n} ${extra}`);

const { data: cs } = await c.from("clinic_settings").select("clinic_id, specialties").single();
const up = await c.from("clinic_settings").update({ specialties: ["general", "deportiva"] }).eq("clinic_id", cs.clinic_id).select("specialties").single();
log("Guarda especialidades del consultorio", !up.error && up.data.specialties.length === 2, up.error?.message ?? "");

const { data: p } = await c.from("patients").select("id").limit(1).single();
const bad = await c.from("patients").update({ eval_profile: "astronauta" }).eq("id", p.id);
log("Rechaza un perfil inexistente", !!bad.error);
const ok = await c.from("patients").update({ eval_profile: "clinica" }).eq("id", p.id);
log("Guarda el perfil del paciente", !ok.error, ok.error?.message ?? "");

const ins = await c.from("anthropometry").insert({
  patient_id: p.id, measured_at: "2026-11-28", weight_kg: 70, height_cm: 175, lengths: { talla_sentado: 91.2 },
  skinfolds: { triceps: 10.2 }, takes: { "s.triceps": [10, 10.4] }, results: {},
}).select("id, lengths, takes").single();
log("Guarda longitudes y tomas repetidas", !ins.error && ins.data.lengths.talla_sentado === 91.2, ins.error?.message ?? "");
if (ins.data) await c.from("anthropometry").delete().eq("id", ins.data.id);

// Restaura el estado previo
await c.from("clinic_settings").update({ specialties: cs.specialties }).eq("clinic_id", cs.clinic_id);
await c.from("patients").update({ eval_profile: null }).eq("id", p.id);
