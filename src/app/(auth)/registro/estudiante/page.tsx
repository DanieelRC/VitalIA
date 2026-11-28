import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/form";
import { NewPasswordField } from "@/components/password-field";
import { PlateMark, Wordmark } from "@/components/plate";
import { Field, Input } from "@/components/ui";
import { LEGAL } from "@/lib/legal";
import { signUpStudent } from "../../actions";

export const metadata = { title: "Plan Estudiante", description: "Todas las herramientas de VitalIA para practicar con casos clínicos ficticios: fórmulas, evaluación, planes, soporte nutricional y asistente IA. $99 al mes con credencial vigente.", alternates: { canonical: "/registro/estudiante" } };

export default function StudentSignUp() {
  return (
    <main className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-md animate-enter">
        <Link href="/" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-text"><ArrowLeft className="size-4" aria-hidden /> Volver al inicio</Link>
        <Link href="/" className="mb-8 flex w-fit items-center gap-2.5 text-text" aria-label="VitalIA, ir al inicio"><PlateMark size={34} /><Wordmark className="text-2xl" /></Link>
        <h1 className="font-display text-3xl font-extrabold tracking-tight">Plan Estudiante</h1>
        <p className="mt-1 text-sm text-muted">$99 al mes con credencial vigente · 7 días de prueba · hasta 30 casos.</p>
        <ul className="mt-3 mb-6 grid gap-1 text-sm">
          <li>✓ Biblioteca de casos clínicos (deportiva, DM2, renal, UCI con enteral, pediatría, embarazo)</li>
          <li>✓ Más de 70 fórmulas con procedimiento, evaluación completa y soporte nutricional</li>
          <li>✓ Planes por equivalentes y asistente IA para revisar tu razonamiento</li>
          <li className="text-muted">Sin portal de pacientes ni directorio: solo casos ficticios.</li>
        </ul>
        <ActionForm action={signUpStudent} className="flex flex-col gap-4">
          <Field label="Tu nombre completo"><Input name="full_name" autoComplete="name" required minLength={3} /></Field>
          <Field label="Universidad y carrera"><Input name="school" required minLength={3} placeholder="Lic. en Nutrición · Universidad…" /></Field>
          <Field label="Credencial vigente o comprobante de inscripción" hint="JPG, PNG o PDF. Solo la ve el equipo de VitalIA para verificarte."><Input type="file" name="credential" accept="image/jpeg,image/png,image/webp,application/pdf" required className="py-2" /></Field>
          <Field label="Correo"><Input name="email" type="email" autoComplete="email" required /></Field>
          <NewPasswordField />
          <p className="rounded-lg bg-surface-2 p-3 text-xs leading-relaxed text-muted">
            {LEGAL.company} usará tu nombre, correo, universidad y credencial para crear tu cuenta y verificar que eres estudiante. Conservamos la
            credencial mientras tengas el plan. Consulta el <Link href="/privacidad" target="_blank" className="underline">aviso de privacidad</Link>.
          </p>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="no_real" required className="mt-0.5 size-4 accent-[var(--primary)]" /><span>Solo usaré casos ficticios; no capturaré datos de pacientes reales.</span></label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="terms" required className="mt-0.5 size-4 accent-[var(--primary)]" />
            <span>Acepto los <Link href="/terminos" target="_blank" className="font-semibold text-primary underline">términos</Link> y el <Link href="/privacidad" target="_blank" className="font-semibold text-primary underline">aviso de privacidad</Link>.</span>
          </label>
          <SubmitButton pendingText="Creando…">Crear cuenta de estudiante</SubmitButton>
        </ActionForm>
        <p className="mt-6 text-center text-sm text-muted">¿Ya ejerces? <Link href="/registro" className="font-semibold text-primary hover:underline">Crea tu consultorio</Link></p>
      </div>
    </main>
  );
}
