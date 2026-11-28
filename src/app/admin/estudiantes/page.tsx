import { revalidatePath } from "next/cache";
import { Badge, Card, Empty, fmtDate, PageHeader } from "@/components/ui";
import { logAdminAction, requireAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/server";

export const metadata = { title: "Estudiantes" };

async function verify(clinicId: string, status: "verificada" | "rechazada", fd: FormData) {
  "use server";
  const s = await requireAdmin();
  const note = String(fd.get("note") ?? "").trim().slice(0, 500) || null;
  const until = new Date(Date.now() + 365 * 864e5).toISOString().slice(0, 10);
  await createAdminClient().from("clinics").update({ student_status: status, student_note: note, student_verified_until: status === "verificada" ? until : null }).eq("id", clinicId);
  await logAdminAction({ adminId: s.userId, clinicId, action: `estudiante_${status}`, reason: note ?? (status === "verificada" ? "Credencial vigente" : "Credencial no válida") });
  revalidatePath("/admin/estudiantes");
}

type Row = { id: string; name: string; status: string; student_status: string | null; student_school: string | null; student_doc_path: string | null; student_verified_until: string | null; created_at: string };

export default async function Students() {
  await requireAdmin();
  const admin = createAdminClient();
  const { data } = await admin.from("clinics").select("id, name, status, student_status, student_school, student_doc_path, student_verified_until, created_at").eq("kind", "estudiante").order("created_at", { ascending: false }).limit(200);
  const rows = (data ?? []) as Row[];
  // Enlaces firmados de 10 minutos para ver la credencial
  const links = Object.fromEntries(await Promise.all(rows.filter((r) => r.student_doc_path).map(async (r) => {
    const { data: u } = await admin.storage.from("student-docs").createSignedUrl(r.student_doc_path!, 600);
    return [r.id, u?.signedUrl ?? null] as const;
  })));
  const pending = rows.filter((r) => r.student_status === "pendiente");

  const item = (r: Row) => (
    <li key={r.id} className="rounded-xl border border-border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <strong>{r.name.replace(/^Estudio de /, "")}</strong><span className="text-muted">{r.student_school}</span>
        <Badge tone={r.student_status === "verificada" ? "primary" : r.student_status === "rechazada" ? "danger" : "warn"}>{r.student_status ?? "—"}</Badge>
        <span className="text-muted">alta {fmtDate(r.created_at)}{r.student_verified_until ? ` · vigente hasta ${fmtDate(r.student_verified_until)}` : ""}</span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        {links[r.id] ? <a href={links[r.id]!} target="_blank" rel="noreferrer" className="font-semibold text-primary hover:underline">Ver credencial</a> : <span className="text-muted">Sin credencial</span>}
        <form action={verify.bind(null, r.id, "verificada")} className="flex gap-2"><input name="note" placeholder="Nota (opcional)" className="h-9 rounded-full border border-border bg-surface px-3" /><button className="font-semibold text-primary hover:underline">Verificar 1 año</button></form>
        <form action={verify.bind(null, r.id, "rechazada")} className="flex gap-2"><input name="note" placeholder="Motivo" className="h-9 rounded-full border border-border bg-surface px-3" /><button className="font-semibold text-danger hover:underline">Rechazar</button></form>
      </div>
    </li>
  );
  return (
    <>
      <PageHeader title="Estudiantes" subtitle="Verifica que la credencial o el comprobante de inscripción esté vigente y a nombre de la persona. La verificación dura un año." />
      <div className="grid gap-4">
        <Card title={`Por verificar (${pending.length})`}>{pending.length ? <ul className="grid gap-2">{pending.map(item)}</ul> : <Empty>No hay credenciales pendientes.</Empty>}</Card>
        <Card title="Todas las cuentas de estudiante">{rows.length ? <ul className="grid gap-2">{rows.map(item)}</ul> : <Empty>Aún no hay estudiantes.</Empty>}</Card>
      </div>
    </>
  );
}
