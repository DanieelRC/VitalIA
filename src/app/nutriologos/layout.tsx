import Link from "next/link";
import { PlateMark, Wordmark } from "@/components/plate";
import { getSession } from "@/lib/supabase/server";

export default async function DirectoryLayout({ children }: { children: React.ReactNode }) {
  const s = await getSession();
  const account = s ? (s.role === "nutriologo" ? "/consultorio" : s.patientId ? "/portal" : "/mi-cuenta") : null;
  return (
    <div className="min-h-screen bg-bg">
      <header className="sticky top-0 z-40 border-b border-border bg-bg/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
          <Link href="/" className="flex items-center gap-2 text-text" aria-label="VitalIA, inicio"><PlateMark size={26} /><Wordmark className="text-xl" /></Link>
          <nav className="flex items-center gap-1 text-sm">
            <Link href="/nutriologos" className="hidden rounded-full px-3 py-2 font-semibold hover:bg-surface-2 sm:inline-block">Buscar nutriólogo</Link>
            <Link href="/registro" className="hidden rounded-full px-3 py-2 text-muted hover:bg-surface-2 hover:text-text md:inline-block">Soy nutriólogo</Link>
            {account
              ? <Link href={account} className="rounded-full bg-primary px-4 py-2 font-semibold text-primary-fg">Mi cuenta</Link>
              : <Link href="/login?next=/nutriologos" className="rounded-full border border-border px-4 py-2 font-semibold hover:bg-surface-2">Iniciar sesión</Link>}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:py-8">{children}</main>
      <footer className="mx-auto max-w-6xl px-4 pb-10 text-xs text-muted">
        Calificaciones solo de pacientes verificados con consultas completadas. Mapas © colaboradores de OpenStreetMap.{" "}
        <Link href="/privacidad" className="underline">Aviso de privacidad</Link> · <Link href="/terminos" className="underline">Términos</Link>
      </footer>
    </div>
  );
}
