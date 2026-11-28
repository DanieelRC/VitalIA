// Restaura en la base LOCAL las cuentas de prueba definidas en .env.local (sin imprimir credenciales).
import { createClient } from "@supabase/supabase-js";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (!/localhost|127\.0\.0\.1/.test(url)) throw new Error("Solo local");
process.argv = [process.argv[0], "create-admin.mjs", process.env.DEV_ADMIN_EMAIL, "Nutrióloga QA", process.env.DEV_ADMIN_PASSWORD];
process.env.CLINIC_STATUS = "activa"; process.env.PLAN = "pmax";
await import("./create-admin.mjs");
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { data: list } = await admin.auth.admin.listUsers({ perPage: 1000 });
const nutri = list.users.find((u) => u.email?.toLowerCase() === process.env.DEV_ADMIN_EMAIL.toLowerCase());
const { data: prof } = await admin.from("profiles").select("clinic_id").eq("id", nutri.id).single();
await admin.from("patients").insert({ clinic_id: prof.clinic_id, full_name: "Paciente b", email: process.env.DEV_PATIENT_EMAIL, birth_date: "1990-01-01", sex: "F", privacy_accepted_at: new Date().toISOString() });
const { error } = await admin.auth.admin.createUser({ email: process.env.DEV_PATIENT_EMAIL, password: process.env.DEV_PATIENT_PASSWORD, email_confirm: true, user_metadata: { full_name: "Paciente b" } });
console.log(error ? "paciente: " + error.message : "Cuentas de prueba restauradas");
