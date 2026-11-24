"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, requireRole } from "@/lib/supabase/server";

const PATH = "/consultorio/notificaciones";

export async function markAllRead() {
  await requireRole("nutriologo");
  const supabase = await createClient();
  await supabase.from("staff_notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
  revalidatePath(PATH);
}

export async function setRead(id: string, read: boolean) {
  await requireRole("nutriologo");
  if (!z.uuid().safeParse(id).success) return;
  const supabase = await createClient();
  await supabase.from("staff_notifications").update({ read_at: read ? new Date().toISOString() : null }).eq("id", id);
  revalidatePath(PATH);
}
