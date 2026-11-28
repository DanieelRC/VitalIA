"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Send } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button, cn, field, fmtDateTime } from "./ui";
import { autoGrow, bottomPin, useFitHeight } from "./use-fit-height";

type Msg = { id: string; patient_id: string; sender_id: string; body: string; created_at: string };

/** Hilo de mensajes paciente–nutriólogo con actualizaciones en tiempo real (Supabase Realtime + RLS). */
export function ChatThread({ patientId, me, initial, send }: {
  patientId: string; me: string; initial: Msg[]; send: (body: string) => Promise<{ error?: string; message?: Msg }>;
}) {
  const add = (msg: Msg) => setMessages((m) => (m.some((x) => x.id === msg.id) ? m : [...m, msg]));
  const [messages, setMessages] = useState(initial);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const pin = useMemo(bottomPin, []);
  useFitHeight(box);

  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;
    // Realtime evalúa RLS con el JWT del usuario: hay que pasarlo antes de suscribirse, o se conecta como anónimo.
    supabase.auth.getSession().then(async ({ data }) => {
      if (cancelled) return;
      if (data.session) await supabase.realtime.setAuth(data.session.access_token);
      channel = supabase
        .channel(`messages:${patientId}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `patient_id=eq.${patientId}` },
          (payload) => add(payload.new as Msg))
        .subscribe();
    });
    return () => { cancelled = true; if (channel) supabase.removeChannel(channel); };
  }, [patientId]);

  // Solo se desplaza la lista (nunca la página); al abrir, se muestra el último mensaje
  useEffect(() => { pin.scroll(list.current); }, [pin, messages.length]);

  const submit = () => {
    const body = text.trim();
    if (!body) return;
    setError(null);
    start(async () => {
      const res = await send(body);
      if (res.error) return setError(res.error);
      setText("");
      const ta = box.current?.querySelector("textarea"); if (ta) ta.style.height = "";
      pin.scroll(list.current, true);
      if (res.message) add(res.message);
    });
  };

  return (
    <div ref={box} className="flex h-[70vh] flex-col overflow-hidden rounded-xl border border-border bg-surface">
      <div ref={list} onScroll={pin.onScroll} className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-4">
        {messages.length === 0 && <p className="text-center text-sm text-muted">Aún no hay mensajes.</p>}
        {messages.map((m) => (
          <div key={m.id} className={cn("flex", m.sender_id === me ? "justify-end" : "justify-start")}>
            <div className={cn("max-w-[80%] rounded-2xl px-3 py-2 text-sm", m.sender_id === me ? "bg-primary text-primary-fg" : "bg-surface-2")}>
              <p className="whitespace-pre-wrap">{m.body}</p>
              <p className="mt-1 text-[10px] opacity-70">{fmtDateTime(m.created_at)}</p>
            </div>
          </div>
        ))}
      </div>
      {error && <p className="px-4 text-sm text-danger">{error}</p>}
      <div className="flex shrink-0 items-end gap-2 border-t border-border p-2 sm:p-3">
        <textarea value={text} onChange={(e) => { setText(e.target.value); autoGrow(e.currentTarget); }} rows={1} maxLength={4000} placeholder="Escribe un mensaje…"
          aria-label="Tu mensaje" className={cn(field, "max-h-40 min-h-11 resize-none py-2.5")}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) { e.preventDefault(); submit(); } }} />
        <Button onClick={submit} disabled={pending || !text.trim()} aria-label="Enviar" className="size-11 shrink-0"><Send className="size-4" /></Button>
      </div>
    </div>
  );
}
