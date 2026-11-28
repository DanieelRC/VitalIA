import Link from "next/link";
import { redirect } from "next/navigation";
import { Search } from "lucide-react";
import { ActionForm, ConfirmButton, SubmitButton } from "@/components/form";
import { PlateMark, Wordmark } from "@/components/plate";
import { Alert, Badge, Card, Empty, fmtDateTime, Textarea } from "@/components/ui";
import { signOut } from "@/app/(auth)/actions";
import { MODALITY_LABEL, money, type Modality } from "@/lib/directory";
import { getSession, createClient } from "@/lib/supabase/server";
import { cancelRequest, endLink, saveReview } from "./actions";

export const metadata = { title: "Mi cuenta", robots: { index: false } };

type Req = { id: string; status: string; modality: Modality; quote_total: number; preferred_start: string | null; final_price: number | null; final_start: string | null; reply: string | null; created_at: string; clinic: string; slug: string | null };
type Target = { clinic_id: string; clinic: string; slug: string | null; can_review: boolean; review: { rating: number; trato: number | null; claridad: number | null; resultados: number | null; puntualidad: number | null; comment: string | null; reply: string | null; status: string } | null };
const STATUS: Record<string, [string, "warn" | "info" | "primary" | "neutral" | "danger"]> = {
  enviada: ["Enviada · esperando respuesta", "warn"], contrapropuesta: ["El nutriólogo te propone otra opción", "info"], aceptada: ["Aceptada", "primary"],
  rechazada: ["No disponible", "neutral"], cancelada: ["Cancelada", "neutral"],
};

export default async function MyAccount({ searchParams }: { searchParams: Promise<{ desvinculado?: string }> }) {
  const s = await getSession();
  if (!s) redirect("/login?next=/mi-cuenta");
  if (s.role !== "paciente") redirect("/");
  const { desvinculado } = await searchParams;
  const supabase = await createClient();
  const [{ data: reqs }, { data: targets }] = await Promise.all([supabase.rpc("my_requests"), supabase.rpc("my_review_targets")]);
  const R = (reqs ?? []) as Req[], T = (targets ?? []) as Target[];

  return (
    <div className="min-h-screen bg-bg">
      <header className="border-b border-border">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2 text-text"><PlateMark size={26} /><Wordmark className="text-xl" /></Link>
          <form action={signOut}><button className="text-sm text-muted hover:text-text">Cerrar sesión</button></form>
        </div>
      </header>
      <main className="mx-auto grid max-w-3xl gap-4 px-4 py-6">
        <h1 className="font-display text-3xl font-extrabold tracking-tight">Hola{s.fullName ? `, ${s.fullName.split(" ")[0]}` : ""}</h1>
        {desvinculado && <Alert tone="info">Terminaste el vínculo con tu nutriólogo. Tu expediente se conserva con él como marca la ley; ya puedes elegir otro.</Alert>}

        {s.patientId ? (
          <Card title="Tu nutriólogo">
            <p className="text-sm text-muted">Tu plan, citas, mensajes y seguimiento están en tu portal.</p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Link href="/portal" className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-bold text-primary-fg">Ir a mi portal</Link>
              <form action={endLink}><ConfirmButton message="¿Terminar el vínculo con tu nutriólogo? Perderás acceso a tu portal; tu expediente se queda con él.">Cambiar de nutriólogo</ConfirmButton></form>
            </div>
          </Card>
        ) : (
          <Card title="Encuentra tu nutriólogo">
            <p className="text-sm text-muted">Busca por cercanía, especialidad y precio; cotiza y envía tu solicitud. Cuando te acepten, aquí mismo se abre tu portal.</p>
            <Link href="/nutriologos" className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-primary-fg"><Search className="size-4" aria-hidden />Buscar nutriólogos</Link>
          </Card>
        )}

        <Card title="Mis solicitudes">
          {R.length ? (
            <ul className="grid gap-3">
              {R.map((r) => (
                <li key={r.id} className="rounded-xl border border-border p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">{r.slug ? <Link href={`/nutriologos/${r.slug}`} className="hover:underline">{r.clinic}</Link> : r.clinic}</span>
                    <Badge tone={STATUS[r.status]?.[1] ?? "neutral"}>{STATUS[r.status]?.[0] ?? r.status}</Badge>
                  </div>
                  <p className="mt-1 text-muted">{MODALITY_LABEL[r.modality]} · cotización {money(Number(r.quote_total))} · enviada {fmtDateTime(r.created_at)}{r.preferred_start ? ` · preferiste ${fmtDateTime(r.preferred_start)}` : ""}</p>
                  {(r.status === "contrapropuesta" || r.status === "aceptada") && (r.final_price != null || r.final_start) && (
                    <p className="mt-1">{r.status === "aceptada" ? "Confirmado" : "Propuesta"}: {r.final_price != null ? money(Number(r.final_price)) : ""}{r.final_start ? ` · ${fmtDateTime(r.final_start)}` : ""}</p>
                  )}
                  {r.reply && <p className="mt-1 rounded-lg bg-surface-2 p-2">«{r.reply}»</p>}
                  {r.status === "contrapropuesta" && <p className="mt-1 text-muted">Si te parece bien, el nutriólogo la confirma al aceptar tu solicitud; si no, cancélala y elige a alguien más.</p>}
                  {r.status === "aceptada" && <Link href="/portal" className="mt-2 inline-block font-semibold text-primary hover:underline">Ir a mi portal →</Link>}
                  {(r.status === "enviada" || r.status === "contrapropuesta") && (
                    <form action={async () => { "use server"; await cancelRequest(r.id); }} className="mt-2"><ConfirmButton message="¿Cancelar esta solicitud?">Cancelar solicitud</ConfirmButton></form>
                  )}
                </li>
              ))}
            </ul>
          ) : <Empty>Aún no envías solicitudes.</Empty>}
        </Card>

        {T.length > 0 && (
          <Card title="Califica a tu nutriólogo">
            <div className="grid gap-4">
              {T.map((t) => (
                <div key={t.clinic_id} className="rounded-xl border border-border p-3">
                  <p className="font-semibold">{t.clinic}</p>
                  {!t.can_review && !t.review ? (
                    <p className="mt-1 text-sm text-muted">Podrás calificar cuando tengas al menos una consulta completada y 30 días de seguimiento.</p>
                  ) : (
                    <ActionForm action={saveReview.bind(null, t.clinic_id)} className="mt-2 grid gap-3">
                      <Rating name="rating" label="Calificación general" value={t.review?.rating} required />
                      <div className="grid gap-2 sm:grid-cols-2">
                        <Rating name="trato" label="Trato" value={t.review?.trato} />
                        <Rating name="claridad" label="Claridad del plan" value={t.review?.claridad} />
                        <Rating name="resultados" label="Resultados" value={t.review?.resultados} />
                        <Rating name="puntualidad" label="Puntualidad" value={t.review?.puntualidad} />
                      </div>
                      <Textarea name="comment" rows={3} defaultValue={t.review?.comment ?? ""} placeholder="Cuenta tu experiencia (sin datos de salud que no quieras hacer públicos)" aria-label="Comentario" />
                      {t.review?.reply && <p className="rounded-lg bg-surface-2 p-2 text-sm"><span className="font-semibold">Respuesta:</span> {t.review.reply}</p>}
                      <div><SubmitButton size="sm">{t.review ? "Actualizar reseña" : "Publicar reseña"}</SubmitButton></div>
                    </ActionForm>
                  )}
                </div>
              ))}
            </div>
          </Card>
        )}
      </main>
    </div>
  );
}

function Rating({ name, label, value, required }: { name: string; label: string; value?: number | null; required?: boolean }) {
  return (
    <fieldset className="text-sm">
      <legend className="mb-1">{label}</legend>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="grid size-10 cursor-pointer place-items-center rounded-full border border-border has-[:checked]:border-[var(--g-cereales)] has-[:checked]:bg-[var(--g-cereales)]/20">
            <input type="radio" name={name} value={n} defaultChecked={value === n} required={required} className="sr-only" />{n}★
          </label>
        ))}
      </div>
    </fieldset>
  );
}
