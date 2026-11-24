import { NextResponse } from "next/server";
import { createClient, getSession } from "@/lib/supabase/server";

/** Avisos sin leer del consultorio (para la campana). Solo para nutriólogos. */
export async function GET() {
  const s = await getSession();
  if (!s || s.role !== "nutriologo") return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const supabase = await createClient();
  const [all, important] = await Promise.all([
    supabase.from("staff_notifications").select("id", { count: "exact", head: true }).is("read_at", null),
    supabase.from("staff_notifications").select("id", { count: "exact", head: true }).is("read_at", null).in("priority", ["urgente", "alta"]),
  ]);
  return NextResponse.json({ unread: all.count ?? 0, important: important.count ?? 0 }, { headers: { "Cache-Control": "no-store" } });
}
