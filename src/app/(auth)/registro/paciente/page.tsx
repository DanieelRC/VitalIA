import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/form";
import { NewPasswordField } from "@/components/password-field";
import { PlateMark, Wordmark } from "@/components/plate";
import { Field, Input } from "@/components/ui";
import { LEGAL } from "@/lib/legal";
import { signUpPatient } from "../../actions";

export const metadata = { title: "Crea tu cuenta de paciente", description: "Cuenta gratuita para encontrar nutriólogo cerca de ti, cotizar y pedir tu primera consulta.", alternates: { canonical: "/registro/paciente" } };

export default async function PatientSignUp({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <main className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-md animate-enter">
        <Link href={next ?? "/nutriologos"} className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-text"><ArrowLeft className="size-4" aria-hidden /> Volver</Link>
        <Link href="/" className="mb-8 flex w-fit items-center gap-2.5 text-text" aria-label="VitalIA, ir al inicio"><PlateMark size={34} /><Wordmark className="text-2xl" /></Link>
        <h1 className="font-display text-3xl font-extrabold tracking-tight">Crea tu cuenta gratis</h1>
        <p className="mt-1 mb-6 text-sm text-muted">Para enviar solicitudes a nutriólogos, ver sus respuestas y, cuando te acepten, tener tu plan y seguimiento en un solo lugar.</p>
        <ActionForm action={signUpPatient} className="flex flex-col gap-4">
          {next && <input type="hidden" name="next" value={next} />}
          <Field label="Tu nombre completo"><Input name="full_name" autoComplete="name" required minLength={3} /></Field>
          <Field label="Correo"><Input name="email" type="email" autoComplete="email" required /></Field>
          <NewPasswordField />
          <p className="rounded-lg bg-surface-2 p-3 text-xs leading-relaxed text-muted">
            {LEGAL.company} usará tu nombre y correo para crear tu cuenta y enviar tus solicitudes al nutriólogo que elijas. Tus datos de salud los
            trata el nutriólogo que te acepte, con su propio aviso de privacidad. Consulta el <Link href="/privacidad" target="_blank" className="underline">aviso de privacidad integral</Link>.
          </p>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="terms" required className="mt-0.5 size-4 accent-[var(--primary)]" />
            <span>Acepto los <Link href="/terminos" target="_blank" className="font-semibold text-primary underline">términos</Link> y el <Link href="/privacidad" target="_blank" className="font-semibold text-primary underline">aviso de privacidad</Link>.</span>
          </label>
          <SubmitButton pendingText="Creando…">Crear cuenta</SubmitButton>
        </ActionForm>
        <p className="mt-6 text-center text-sm text-muted">¿Ya tienes cuenta? <Link href={`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-primary hover:underline">Inicia sesión</Link> · ¿Eres nutriólogo? <Link href="/registro" className="font-semibold text-primary hover:underline">Crea tu consultorio</Link></p>
      </div>
    </main>
  );
}
