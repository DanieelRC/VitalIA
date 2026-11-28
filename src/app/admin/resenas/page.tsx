import { revalidatePath } from "next/cache";
import { Stars } from "@/components/stars";
import { Badge, Card, Empty, fmtDateTime, PageHeader } from "@/components/ui";
import { logAdminAction, requireAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/server";

export const metadata = { title: "Reseñas" };

type Row = { id: string; clinic_id: string; rating: number; comment: string | null; reply: string | null; status: string; report_reason: string | null; created_at: string; };

async function moderate(id: string, clinicId: string, status: "publicada" | "oculta") {
  "use server";
  const s = await requireAdmin();
  await createAdminClient().rpc("moderate_review", { p_id: id, p_status: status });
  await logAdminAction({ adminId: s.userId, clinicId, action: `resena_${status}`, reason: status === "oculta" ? "Reseña reportada: incumple las reglas" : "Reseña reportada revisada: se mantiene" });
  revalidatePath("/admin/resenas");
}

export default async function AdminReviews() {
  await requireAdmin();
  const admin = createAdminClient();
  const [{ data: reported }, { data: recent }] = await Promise.all([
    admin.from("reviews").select("id, clinic_id, rating, comment, reply, status, report_reason, created_at").eq("status", "reportada").order("created_at"),
    admin.from("reviews").select("id, clinic_id, rating, comment, reply, status, report_reason, created_at").neq("status", "reportada").order("created_at", { ascending: false }).limit(30),
  ]);
  const { data: names } = await admin.from("clinic_settings").select("clinic_id, name, nutritionist_name");
  const nameOf = Object.fromEntries((names ?? []).map((c) => [c.clinic_id, c.nutritionist_name ?? c.name]));
  const item = (r: Row) => (
    <li key={r.id} className="rounded-xl border border-border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2"><Stars n={r.rating} /><strong>{nameOf[r.clinic_id]}</strong><span className="text-muted">{fmtDateTime(r.created_at)}</span><Badge tone={r.status === "oculta" ? "danger" : r.status === "reportada" ? "warn" : "primary"}>{r.status}</Badge></div>
      {r.comment && <p className="mt-1.5">{r.comment}</p>}
      {r.report_reason && <p className="mt-1 text-warn">Motivo del reporte: {r.report_reason}</p>}
      <div className="mt-2 flex gap-3">
        {r.status !== "oculta" && <form action={moderate.bind(null, r.id, r.clinic_id, "oculta")}><button className="font-semibold text-danger hover:underline">Ocultar</button></form>}
        {r.status !== "publicada" && <form action={moderate.bind(null, r.id, r.clinic_id, "publicada")}><button className="font-semibold text-primary hover:underline">Publicar</button></form>}
      </div>
    </li>
  );
  return (
    <>
      <PageHeader title="Reseñas" subtitle="Moderación: oculta solo reseñas con lenguaje ofensivo, datos personales o que no describan una experiencia real. Todo queda en la bitácora." />
      <div className="grid gap-4">
        <Card title={`Reportadas (${reported?.length ?? 0})`}>{reported?.length ? <ul className="grid gap-2">{(reported as unknown as Row[]).map(item)}</ul> : <Empty>No hay reseñas reportadas.</Empty>}</Card>
        <Card title="Recientes">{recent?.length ? <ul className="grid gap-2">{(recent as unknown as Row[]).map(item)}</ul> : <Empty>Sin reseñas todavía.</Empty>}</Card>
      </div>
    </>
  );
}
