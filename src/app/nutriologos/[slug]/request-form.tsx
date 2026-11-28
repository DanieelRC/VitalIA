"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AddressSearch, type GeoResult } from "@/components/address-search";
import { ActionForm, SubmitButton, type FormState } from "@/components/form";
import { Alert, Field, Input, Select, Textarea, cn } from "@/components/ui";
import { MODALITY_LABEL, buildQuote, effectivePrice, matchArea, money, type Area, type Location, type Modality, type Service } from "@/lib/directory";

const dayFmt = new Intl.DateTimeFormat("es-MX", { timeZone: "America/Mexico_City", weekday: "short", day: "numeric", month: "short" });
const timeFmt = new Intl.DateTimeFormat("es-MX", { timeZone: "America/Mexico_City", hour: "2-digit", minute: "2-digit" });

/** Cotización al instante y solicitud de primera consulta. */
export function RequestForm({ action, modalities, services, areas, locations, slots, session, next }: {
  action: (p: FormState, fd: FormData) => Promise<FormState>; modalities: Modality[]; services: Service[]; areas: Area[]; locations: Location[];
  slots: { start: string; end: string }[]; session: "none" | "patient" | "staff"; next: string;
}) {
  const [modality, setModality] = useState<Modality>(modalities[0]);
  const list = services.filter((s) => s.modality === modality);
  const [picked, setPicked] = useState<string[]>(() => { const f = list.find((s) => s.is_first) ?? list[0]; return f ? [f.id] : []; });
  const [geo, setGeo] = useState<GeoResult | null>(null);
  const [slot, setSlot] = useState("");
  const zone = modality === "domicilio" && geo ? matchArea(areas, geo) : null;
  const extra = zone?.ok && Number(zone.area.extra_fee) > 0 ? { label: `Traslado (${zone.area.name ?? "zona"})`, amount: Number(zone.area.extra_fee) } : null;
  const quote = buildQuote(list, picked, extra);
  const days = useMemo(() => {
    const m = new Map<string, { start: string; end: string }[]>();
    for (const s of slots.slice(0, 120)) { const k = dayFmt.format(new Date(s.start)); m.set(k, [...(m.get(k) ?? []), s]); }
    return [...m].slice(0, 10);
  }, [slots]);

  const changeModality = (m: Modality) => {
    setModality(m);
    const l = services.filter((s) => s.modality === m), f = l.find((s) => s.is_first) ?? l[0];
    setPicked(f ? [f.id] : []);
  };

  return (
    <ActionForm action={action} className="grid gap-4">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">¿Cómo quieres tu consulta?</legend>
        <div className="flex flex-wrap gap-2">
          {modalities.map((m) => (
            <label key={m} className={cn("flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold", modality === m ? "border-primary bg-primary-soft text-primary" : "border-border")}>
              <input type="radio" name="modality" value={m} checked={modality === m} onChange={() => changeModality(m)} className="sr-only" />{MODALITY_LABEL[m]}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Servicios</legend>
        {list.length ? (
          <div className="grid gap-2">
            {list.map((s) => (
              <label key={s.id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3 has-[:checked]:border-primary has-[:checked]:bg-primary-soft/60">
                <input type="checkbox" name="services" value={s.id} checked={picked.includes(s.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, s.id] : picked.filter((x) => x !== s.id))} className="mt-1" />
                <span className="min-w-0 flex-1 text-sm">
                  <span className="flex flex-wrap justify-between gap-2"><strong>{s.name}{s.sessions > 1 ? ` · ${s.sessions} sesiones` : ""}</strong>
                    <span className="tabular font-semibold">{s.price_from ? "desde " : ""}{money(effectivePrice(s))}{effectivePrice(s) < Number(s.price) && <s className="ml-1 font-normal text-muted">{money(Number(s.price))}</s>}</span></span>
                  <span className="text-muted">{s.duration_min} min{s.description ? ` · ${s.description}` : ""}</span>
                </span>
              </label>
            ))}
          </div>
        ) : <p className="text-sm text-muted">No hay servicios publicados en esta modalidad.</p>}
      </fieldset>

      {modality === "consultorio" && locations.length > 1 && (
        <Field label="Sede"><Select name="location_id">{locations.map((l) => <option key={l.id} value={l.id}>{l.label} · {l.address}</option>)}</Select></Field>
      )}
      {modality === "consultorio" && locations.length === 1 && <input type="hidden" name="location_id" value={locations[0].id} />}
      {modality === "domicilio" && (
        <div className="grid gap-2">
          <p className="text-sm font-semibold">Tu dirección (para confirmar que va a tu zona)</p>
          <AddressSearch onSelect={setGeo} />
          <input type="hidden" name="lat" value={geo?.lat ?? ""} /><input type="hidden" name="lng" value={geo?.lng ?? ""} /><input type="hidden" name="area" value={geo?.area ?? ""} />
          {geo && <Input name="address" defaultValue={geo.label.split(",").slice(0, 4).join(",")} key={geo.label} aria-label="Dirección completa" placeholder="Calle, número e interior" />}
          {zone && (zone.ok ? <Alert tone="primary">Sí atiende en tu zona{extra ? ` (traslado ${money(extra.amount)})` : ""}.</Alert> : <Alert tone="warn">{zone.reason}</Alert>)}
        </div>
      )}

      {days.length > 0 && (
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Horario preferido <span className="font-normal text-muted">(el nutriólogo lo confirma)</span></legend>
          <div className="grid max-h-64 gap-2 overflow-y-auto pr-1">
            {days.map(([d, ss]) => (
              <div key={d}>
                <p className="mb-1 text-xs font-semibold capitalize text-muted">{d}</p>
                <div className="flex flex-wrap gap-1.5">
                  {ss.map((s) => (
                    <button key={s.start} type="button" onClick={() => setSlot(slot === s.start ? "" : s.start)} aria-pressed={slot === s.start}
                      className={cn("min-h-9 rounded-full border px-3 text-sm tabular", slot === s.start ? "border-primary bg-primary text-primary-fg" : "border-border hover:bg-surface-2")}>
                      {timeFmt.format(new Date(s.start))}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <input type="hidden" name="slot" value={slot} />
        </fieldset>
      )}

      <section className="rounded-2xl bg-surface-2 p-4" aria-live="polite">
        <p className="text-sm font-semibold">Tu cotización</p>
        <ul className="mt-2 grid gap-1 text-sm">
          {quote.lines.map((l, i) => <li key={i} className="flex justify-between gap-3"><span>{l.label}</span><span className="tabular">{money(l.amount)}</span></li>)}
        </ul>
        <p className="mt-2 flex justify-between border-t border-border pt-2 font-display text-xl font-bold"><span>Total</span><span className="tabular">{quote.fromPrice ? "desde " : ""}{money(quote.total)}</span></p>
        <p className="mt-1 text-xs text-muted">El nutriólogo confirma el precio final al aceptar tu solicitud. El pago se acuerda directamente con él.</p>
      </section>

      {session === "patient" ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tu nombre"><Input name="patient_name" required autoComplete="name" /></Field>
            <Field label="Teléfono (opcional)"><Input name="phone" type="tel" autoComplete="tel" /></Field>
            <Field label="Edad"><Input name="age" inputMode="numeric" /></Field>
            <Field label="Tu objetivo"><Input name="goal" placeholder="Bajar de peso, rendir más en el gym…" /></Field>
          </div>
          <Field label="Mensaje (opcional)"><Textarea name="message" rows={2} placeholder="Algo que deba saber antes de tu consulta" /></Field>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="consent" required className="mt-0.5" />Acepto compartir estos datos con este nutriólogo para atender mi solicitud.</label>
          <div><SubmitButton>Enviar solicitud</SubmitButton></div>
        </>
      ) : session === "staff" ? (
        <Alert tone="info">Las solicitudes se envían desde una cuenta de paciente.</Alert>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Link href={`/registro/paciente?next=${encodeURIComponent(next)}`} className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-bold text-primary-fg hover:brightness-110">Crear cuenta gratis y enviar</Link>
          <Link href={`/login?next=${encodeURIComponent(next)}`} className="inline-flex min-h-11 items-center rounded-full border border-border px-5 text-sm font-semibold hover:bg-surface-2">Ya tengo cuenta</Link>
        </div>
      )}
    </ActionForm>
  );
}
