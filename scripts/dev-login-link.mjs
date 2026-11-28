// Solo desarrollo local: genera un enlace de acceso de un solo uso para la cuenta de prueba del nutriólogo
// (sin exponer su contraseña). Se niega a correr contra un Supabase que no sea local.
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/.test(url)) throw new Error("Solo para Supabase local.");
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const who = process.argv.includes("--paciente") ? process.env.DEV_PATIENT_EMAIL : process.env.DEV_ADMIN_EMAIL;
const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email: who });
if (error) throw error;
const next = process.argv.slice(2).find((a) => a.startsWith("/")) ?? "/consultorio";
console.log(`http://localhost:3000/auth/confirm?token_hash=${data.properties.hashed_token}&type=magiclink&next=${encodeURIComponent(next)}`);
