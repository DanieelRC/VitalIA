import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient, getSession } from "@/lib/supabase/server";
import { safeUrl } from "@/lib/notifications";

/** Abre un aviso: lo marca como leído y lleva a donde ocurrió (solo rutas del consultorio). */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getSession();
  if (!s || s.role !== "nutriologo") return NextResponse.redirect(new URL("/login", req.url));
  if (!z.uuid().safeParse(id).success) return NextResponse.redirect(new URL("/consultorio/notificaciones", req.url));
  const supabase = await createClient();
  const { data } = await supabase.from("staff_notifications").update({ read_at: new Date().toISOString() }).eq("id", id).select("url").maybeSingle();
  return NextResponse.redirect(new URL(safeUrl(data?.url), req.url), 303);
}
