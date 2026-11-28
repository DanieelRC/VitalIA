import "server-only";
import { sendEmail } from "@/lib/email";
import { renderEmail } from "@/lib/email-layout";
import { createAdminClient } from "@/lib/supabase/server";

/** Envía el enlace para confirmar el correo (nutriólogo o paciente). En desarrollo sin proveedor de correo, lo escribe en la consola. */
export async function sendConfirmation(email: string, opts: { patient?: boolean; next?: string } = {}) {
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error || !data.properties?.hashed_token) return false;
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const link = `${site}/auth/confirm?token_hash=${encodeURIComponent(data.properties.hashed_token)}&type=magiclink&next=${encodeURIComponent(opts.next ?? (opts.patient ? "/mi-cuenta" : "/consultorio?bienvenida=1"))}`;
  const sent = await sendEmail(email, "Confirma tu correo para activar VitalIA", renderEmail({
    preheader: opts.patient ? "Confirma tu correo para enviar tu solicitud al nutriólogo." : "Un paso más: confirma tu correo para empezar a usar tu consultorio.",
    title: "Confirma tu correo",
    paragraphs: [opts.patient
      ? "Hola. Tu cuenta de VitalIA está casi lista. Confirma que este correo es tuyo para buscar nutriólogo, cotizar y pedir tu primera consulta."
      : "Hola. Tu consultorio en VitalIA está casi listo. Confirma que este correo es tuyo para activarlo y empezar tu periodo de prueba."],
    cta: { label: "Confirmar mi correo", url: link },
    note: "El enlace caduca en 1 hora. Si no creaste una cuenta en VitalIA, ignora este mensaje.",
    footer: opts.patient ? "Recibes este correo porque se creó una cuenta de paciente con esta dirección." : "Recibes este correo porque se registró un consultorio con esta dirección.",
  }));
  if ("skipped" in sent && process.env.NODE_ENV === "development") console.info("[registro] enlace de confirmación (solo desarrollo):", link);
  return true;
}
