import { ActionForm, SubmitButton } from "@/components/form";
import { Field, Textarea } from "@/components/ui";
import { submitPreconsult } from "@/lib/actions/preconsult";
import { SYMPTOMS } from "@/lib/preconsult";

const SCALE = ["Casi nada", "Poco", "A medias", "Casi todo", "Todo"];

/** «Antes de tu cita»: 1 minuto para contarle al nutriólogo cómo te fue. Sin calificaciones, solo información. */
export function PreconsultForm() {
  return (
    <ActionForm action={submitPreconsult} className="grid gap-4">
      <fieldset>
        <legend className="mb-2 text-sm font-medium">¿Qué tanto pudiste seguir tu plan?</legend>
        <div className="grid grid-cols-5 gap-1.5">
          {SCALE.map((label, i) => (
            <label key={label} className="cursor-pointer">
              <input type="radio" name="apego" value={i + 1} required className="peer sr-only" />
              <span className="flex min-h-14 flex-col items-center justify-center rounded-xl border border-border px-1 text-center text-xs transition-colors peer-checked:border-primary peer-checked:bg-primary-soft peer-checked:font-semibold peer-checked:text-primary peer-focus-visible:ring-4 peer-focus-visible:ring-primary/20">
                <b className="text-base">{i + 1}</b>{label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">¿Tuviste alguno de estos? <span className="font-normal text-muted">(opcional)</span></legend>
        <div className="flex flex-wrap gap-1.5">
          {SYMPTOMS.map((s) => (
            <label key={s} className="cursor-pointer">
              <input type="checkbox" name="sintomas" value={s} className="peer sr-only" />
              <span className="inline-flex min-h-10 items-center rounded-full border border-border px-3 text-sm transition-colors peer-checked:border-primary peer-checked:bg-primary-soft peer-checked:text-primary peer-focus-visible:ring-4 peer-focus-visible:ring-primary/20">{s}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="¿Qué te funcionó bien?"><Textarea name="logros" rows={2} maxLength={600} placeholder="Desayunar antes de salir, llevar colación…" /></Field>
      <Field label="¿Qué se te dificultó?"><Textarea name="dificil" rows={2} maxLength={600} placeholder="Las cenas, los fines de semana, comer fuera…" /></Field>
      <Field label="¿Algún cambio en tu salud, medicamentos o actividad?"><Textarea name="cambios" rows={2} maxLength={600} /></Field>
      <Field label="¿Qué dudas quieres resolver en la consulta?"><Textarea name="dudas" rows={2} maxLength={800} /></Field>
      <div><SubmitButton>Enviar a mi nutriólogo</SubmitButton></div>
    </ActionForm>
  );
}
