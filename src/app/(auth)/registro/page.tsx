import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { NewPasswordField } from "@/components/password-field";
import { ActionForm, SubmitButton } from "@/components/form";
import { PlateMark, Wordmark } from "@/components/plate";
import { Field, Input } from "@/components/ui";
import { LEGAL } from "@/lib/legal";
import { SPECIALTY_KEYS, SPECIALTY_LABEL } from "@/lib/specialties";
import { signUp } from "../actions";

export const metadata = { title: "Crear consultorio", description: "Crea tu consultorio en VitalIA: expediente, planes por equivalentes SMAE, agenda, pagos y portal del paciente con copiloto de IA.", alternates: { canonical: "/registro" } };

export default function SignUpPage() {
  return (
    <main className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-md animate-enter">
        <Link href="/" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-text"><ArrowLeft className="size-4" aria-hidden /> Volver al inicio</Link>
        <Link href="/" className="mb-8 flex w-fit items-center gap-2.5 text-text" aria-label="VitalIA, ir al inicio"><PlateMark size={34} /><Wordmark className="text-2xl" /></Link>
        <h1 className="font-display text-3xl font-extrabold tracking-tight">Crea tu consultorio</h1>
        <p className="mt-1 mb-6 text-sm text-muted">14 días de prueba con el plan Inicio (hasta 5 pacientes activos). Sin tarjeta.</p>
        <ActionForm action={signUp} className="flex flex-col gap-4">
          <Field label="Tu nombre"><Input name="full_name" autoComplete="name" required minLength={3} /></Field>
          <Field label="Nombre del consultorio" hint="Aparece en los PDF y en el portal de tus pacientes."><Input name="clinic" autoComplete="organization" required minLength={2} /></Field>
          <Field label="Cédula profesional (opcional)" hint="Aparece en tu aviso de privacidad y en los PDF. Puedes agregarla después."><Input name="license" inputMode="numeric" maxLength={20} /></Field>
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Tu especialidad <span className="font-normal text-muted">(adapta medidas y fórmulas; puedes cambiarla después)</span></legend>
            <div className="grid grid-cols-2 gap-2">
              {SPECIALTY_KEYS.map((k) => (
                <label key={k} className="flex cursor-pointer items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary-soft">
                  <input type="checkbox" name="specialties" value={k} defaultChecked={k === "general"} className="size-4 accent-[var(--primary)]" />{SPECIALTY_LABEL[k]}
                </label>
              ))}
            </div>
          </fieldset>
          <Field label="Correo"><Input name="email" type="email" autoComplete="email" required /></Field>
          <NewPasswordField />
          <p className="rounded-lg bg-surface-2 p-3 text-xs leading-relaxed text-muted">
            {LEGAL.company}, con domicilio en {LEGAL.address}, usará tus datos de identificación, contacto y profesionales para crear tu cuenta,
            prestarte el servicio, administrar tu suscripción y darte soporte. Puedes ejercer tus derechos ARCO en {LEGAL.email}. Consulta el{" "}
            <Link href="/privacidad" target="_blank" className="underline">aviso de privacidad integral</Link>.
          </p>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="terms" required className="mt-0.5 size-4 accent-[var(--primary)]" />
            <span>
              Acepto los <Link href="/terminos" target="_blank" className="font-semibold text-primary underline">términos y condiciones</Link>, incluido el contrato de encargo de datos, y el{" "}
              <Link href="/privacidad" target="_blank" className="font-semibold text-primary underline">aviso de privacidad</Link>. Como responsable de los datos de mis pacientes, recabaré su consentimiento.
            </span>
          </label>
          <SubmitButton pendingText="Creando…">Crear consultorio</SubmitButton>
        </ActionForm>
        <p className="mt-6 text-sm text-muted">¿Ya tienes cuenta? <Link href="/login" className="font-semibold text-primary hover:underline">Inicia sesión</Link></p>
      </div>
    </main>
  );
}
