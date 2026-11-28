"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { Bot, Send } from "lucide-react";
import { Alert, Button, cn, field } from "./ui";
import { autoGrow, bottomPin, useFitHeight } from "./use-fit-height";
import { Markdown } from "./markdown";
import { CalcCard, isCalcResult } from "./calc-card";
import type { CalcResult } from "@/lib/ai/calc";

export function AssistantChat({ initial, maxChars, suggestions, disclaimer, patientId, className, quick }: {
  initial: { role: "user" | "assistant"; content: string; cards?: CalcResult[] | null }[]; maxChars: number; suggestions: string[]; disclaimer: string;
  /** Copiloto de consulta: el hilo pertenece al expediente de este paciente */
  patientId?: string; className?: string;
  /** Accesos fijos sobre el campo de texto (pasos de la consulta) */
  quick?: { label: string; text: string }[];
}) {
  const [input, setInput] = useState("");
  const { messages, sendMessage, status, error } = useChat({
    transport: new DefaultChatTransport({
      api: "/api/chat",
      // Solo se envía el texto nuevo: el servidor reconstruye el historial
      prepareSendMessagesRequest: ({ messages }) => {
        const last = messages[messages.length - 1];
        const text = last?.parts.map((p) => (p.type === "text" ? p.text : "")).join("") ?? "";
        return { body: patientId ? { text, patientId } : { text } };
      },
    }),
    messages: initial.map((m, i) => ({ id: `h${i}`, role: m.role, parts: [{ type: "text" as const, text: m.content }] })),
  });
  // Tarjetas de cálculo de conversaciones anteriores (guardadas con la respuesta)
  const savedCards = (id: string) => (id.startsWith("h") ? initial[Number(id.slice(1))]?.cards ?? [] : []);
  const busy = status === "submitted" || status === "streaming";
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const pin = useMemo(bottomPin, []);
  useFitHeight(box);
  const lastLen = messages.at(-1)?.parts.reduce((a, p) => a + (p.type === "text" ? p.text.length : 0), 0) ?? 0;
  // Solo se desplaza la lista (nunca la página) y solo si el usuario ya estaba al final
  useEffect(() => { pin.scroll(list.current); }, [pin, messages.length, lastLen, status]);
  const send = (t: string) => {
    const v = t.trim(); if (!v || busy) return;
    sendMessage({ text: v }); setInput(""); pin.scroll(list.current, true);
    const ta = box.current?.querySelector("textarea"); if (ta) ta.style.height = "";
  };

  return (
    <div ref={box} className={cn("flex h-[75vh] flex-col overflow-hidden rounded-xl border border-border bg-surface", className)}>
      <div ref={list} onScroll={pin.onScroll} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-4">
        {messages.length === 0 && (
          <div className="py-6 text-center">
            <Bot className="mx-auto size-8 text-primary" />
            <p className="mt-2 text-sm text-muted">{disclaimer}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {suggestions.map((s) => <Button key={s} size="sm" variant="secondary" onClick={() => send(s)}>{s}</Button>)}
            </div>
          </div>
        )}
        {messages.map((m) => {
          if (m.role === "user") return (
            <div key={m.id} className="flex justify-end">
              <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl bg-primary px-3 py-2 text-sm text-primary-fg">
                {m.parts.map((p, i) => (p.type === "text" ? <span key={i}>{p.text}</span> : null))}
              </div>
            </div>
          );
          // Respuesta: tarjetas de cálculo (resultado exacto de la herramienta) y texto del modelo, en orden
          return (
            <div key={m.id} className="flex max-w-[92%] flex-col gap-2 sm:max-w-[85%]">
              {savedCards(m.id).map((c, i) => <CalcCard key={`s${i}`} card={c} patientId={patientId} />)}
              {m.parts.map((p, i) => {
                if (p.type === "text") return p.text.trim() ? <div key={i} className="rounded-2xl bg-surface-2 px-3 py-2 text-sm"><Markdown text={p.text} /></div> : null;
                if (!(p.type as string).startsWith("tool-")) return null;
                const t = p as { state?: string; output?: unknown };
                if (t.state === "output-available") {
                  if (isCalcResult(t.output)) return <CalcCard key={i} card={t.output} patientId={patientId} />;
                  // Una herramienta que no pudo completar (falta un dato, paciente no encontrado…): se dice, no se oculta
                  const err = (t.output as { error?: unknown } | null)?.error;
                  return typeof err === "string" ? <p key={i} className="rounded-xl bg-warn-soft px-3 py-2 text-xs text-warn">{err}</p> : null;
                }
                if (t.state === "output-error") return <p key={i} className="text-xs text-warn">No se pudo completar un cálculo.</p>;
                return <p key={i} className="flex items-center gap-2 text-xs text-muted"><span className="size-2 animate-pulse rounded-full bg-primary" />Trabajando con las fórmulas y el expediente…</p>;
              })}
            </div>
          );
        })}
        {status === "submitted" && <p className="text-sm text-muted">Pensando…</p>}
        {error && <Alert tone="warn">{error.message || "No se pudo responder. Intenta más tarde."}</Alert>}
      </div>
      {quick && messages.length > 0 && (
        <div className="flex gap-2 overflow-x-auto border-t border-border px-3 py-2">
          {quick.map((q) => <button key={q.label} type="button" disabled={busy} onClick={() => send(q.text)} className="whitespace-nowrap rounded-full border border-border px-3 py-1 text-xs font-medium text-muted transition-[background-color,color,border-color,transform] duration-200 hover:border-primary/40 hover:bg-primary-soft hover:text-primary active:scale-[0.97] disabled:opacity-50">{q.label}</button>)}
        </div>
      )}
      {messages.length > 0 && <p className="hidden px-4 pt-1 text-[11px] text-muted sm:block">{disclaimer}</p>}
      <form className="flex shrink-0 items-end gap-2 border-t border-border p-2 sm:p-3" onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <textarea value={input} onChange={(e) => { setInput(e.target.value); autoGrow(e.currentTarget); }} rows={1} maxLength={maxChars} placeholder="Escribe tu pregunta…"
          aria-label="Tu mensaje" className={cn(field, "max-h-40 min-h-11 resize-none py-2.5")}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) { e.preventDefault(); send(input); } }} />
        <Button type="submit" disabled={busy || !input.trim()} aria-label="Enviar" className="size-11 shrink-0"><Send className="size-4" /></Button>
      </form>
    </div>
  );
}
