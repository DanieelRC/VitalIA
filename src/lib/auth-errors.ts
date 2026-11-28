import type { AuthError } from "@supabase/supabase-js";

/**
 * Traduce los errores de Supabase Auth a mensajes claros y deja el código en los logs del servidor
 * (nunca el correo ni la contraseña). Antes todo se mostraba como un mensaje genérico y no se sabía la causa.
 */
export function authErrorMessage(error: AuthError, where: "login" | "password"): string {
  const code = error.code ?? (error.status === 429 ? "over_request_rate_limit" : "unknown");
  console.error(`[auth:${where}] ${code} (status ${error.status ?? "?"}): ${error.message}`);
  switch (code) {
    case "invalid_credentials":
      return "Correo o contraseña incorrectos.";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "El servicio recibió demasiados intentos. Espera unos minutos e inténtalo de nuevo.";
    case "same_password":
      return "La nueva contraseña es igual a la anterior. Elige una distinta (o entra con la que ya tienes).";
    case "weak_password": {
      const reasons = (error as AuthError & { reasons?: string[] }).reasons ?? [];
      return reasons.includes("pwned")
        ? "Esa contraseña aparece en filtraciones públicas. Elige otra."
        : "La contraseña no cumple los requisitos: al menos 8 caracteres con letras y números.";
    }
    case "reauthentication_needed":
    case "reauthentication_not_valid":
      return "Por seguridad, pide un enlace nuevo de recuperación y ábrelo de inmediato.";
    case "session_not_found":
    case "session_expired":
    case "refresh_token_not_found":
      return "El enlace ya expiró. Pide uno nuevo en «¿Olvidaste tu contraseña?».";
    case "insufficient_aal":
      return "Tienes verificación en dos pasos: recarga la página y escribe el código de tu app antes de guardar.";
    case "user_banned":
      return "Esta cuenta está bloqueada. Escribe a soporte.";
    case "email_not_confirmed":
      return "Aún no confirmas tu correo.";
    default:
      return `No se pudo completar (${code}). Inténtalo de nuevo o pide un enlace nuevo.`;
  }
}
