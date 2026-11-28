import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient, getSession } from "@/lib/supabase/server";

// Formato de fecha de iCalendar en UTC: 20261128T153000Z
const ics = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (t: string) => t.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, "\\n");

/** Archivo .ics de una cita propia para agregarla al calendario del teléfono. Solo con la sesión del paciente (RLS). */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s || s.role !== "paciente") return new NextResponse("No autorizado", { status: 401 });
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return new NextResponse("No encontrada", { status: 404 });
  const supabase = await createClient();
  const { data: a } = await supabase.from("appointments").select("id, starts_at, ends_at, status").eq("id", id.data).eq("patient_id", s.patientId!).maybeSingle();
  if (!a || a.status === "cancelada") return new NextResponse("No encontrada", { status: 404 });

  // Sin datos clínicos: el calendario puede sincronizarse con otros servicios
  const body = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//VitalIA//Citas//ES", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${a.id}@vitalia`,
    `DTSTAMP:${ics(new Date().toISOString())}`,
    `DTSTART:${ics(a.starts_at)}`,
    `DTEND:${ics(a.ends_at)}`,
    `SUMMARY:${esc("Cita con tu nutriólogo")}`,
    `DESCRIPTION:${esc(a.status === "confirmada" ? "Cita confirmada en VitalIA." : "Cita solicitada en VitalIA; espera la confirmación de tu nutriólogo.")}`,
    "BEGIN:VALARM", "TRIGGER:-PT2H", "ACTION:DISPLAY", `DESCRIPTION:${esc("Tu cita con tu nutriólogo es en 2 horas")}`, "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n");
  return new NextResponse(body, {
    headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `attachment; filename="cita-vitalia.ics"`, "cache-control": "private, no-store" },
  });
}
