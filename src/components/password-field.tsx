"use client";

import { useId, useState } from "react";
import { Check, Circle, Eye, EyeOff } from "lucide-react";
import { PASSWORD_MAX, PASSWORD_MIN, STRENGTH_LABELS, passwordChecks, passwordStrength } from "@/lib/password";
import { Input, cn } from "./ui";

const COLORS = ["var(--danger)", "var(--danger)", "var(--warn)", "var(--primary)", "var(--primary)"];

/**
 * Campo para crear o restablecer contraseña: muestra los requisitos, qué tan segura es
 * y, si se pide, un segundo campo de confirmación que avisa si no coinciden.
 */
export function NewPasswordField({ label = "Contraseña", name = "password", confirmName }: { label?: string; name?: string; confirmName?: string }) {
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const id = useId();
  const checks = passwordChecks(pw);
  const score = passwordStrength(pw);
  const required = checks.filter((c) => c.required);
  const extras = checks.filter((c) => !c.required);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1 text-sm">
        <label htmlFor={`${id}-pw`} className="font-medium">{label}</label>
        <div className="relative">
          <Input
            id={`${id}-pw`} name={name} type={show ? "text" : "password"} autoComplete="new-password" required
            minLength={PASSWORD_MIN} maxLength={PASSWORD_MAX} value={pw} onChange={(e) => setPw(e.target.value)}
            aria-describedby={`${id}-meter ${id}-rules`} className="pr-10"
          />
          <button
            type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}
            className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted transition-colors hover:text-text"
          >
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>

        <div id={`${id}-meter`} className="mt-1.5" aria-live="polite">
          <div className="flex gap-1" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="h-1.5 flex-1 rounded-full bg-surface-2 transition-colors duration-200"
                style={pw && i < Math.max(1, score) ? { background: COLORS[score] } : undefined} />
            ))}
          </div>
          <p className="mt-1 text-xs text-muted">
            {pw ? <>Seguridad: <span className="font-semibold" style={{ color: COLORS[score] }}>{STRENGTH_LABELS[score]}</span></> : "Escribe tu contraseña para ver qué tan segura es."}
          </p>
        </div>

        <div id={`${id}-rules`} className="mt-1 grid gap-x-4 gap-y-1 rounded-lg bg-surface-2 p-3 text-xs sm:grid-cols-2">
          <p className="font-semibold text-text sm:col-span-2">Debe tener:</p>
          {required.map((c) => <Rule key={c.key} ok={c.ok} label={c.label} />)}
          <p className="mt-1 font-semibold text-text sm:col-span-2">Para hacerla más segura:</p>
          {extras.map((c) => <Rule key={c.key} ok={c.ok} label={c.label} />)}
        </div>
      </div>

      {confirmName && (
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={`${id}-confirm`} className="font-medium">Confirmar contraseña</label>
          <Input id={`${id}-confirm`} name={confirmName} type={show ? "text" : "password"} autoComplete="new-password" required
            value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-describedby={`${id}-match`} />
          <p id={`${id}-match`} aria-live="polite" className={cn("min-h-4 text-xs", confirm && confirm !== pw ? "text-danger" : "text-primary")}>
            {confirm ? (confirm === pw ? "Las contraseñas coinciden." : "Las contraseñas no coinciden.") : ""}
          </p>
        </div>
      )}
    </div>
  );
}

function Rule({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className={cn("flex items-center gap-1.5 transition-colors", ok ? "text-primary" : "text-muted")}>
      {ok ? <Check className="size-3.5 shrink-0" aria-hidden /> : <Circle className="size-3.5 shrink-0" aria-hidden />}
      <span>{label}<span className="sr-only">{ok ? " (cumplido)" : " (pendiente)"}</span></span>
    </span>
  );
}
