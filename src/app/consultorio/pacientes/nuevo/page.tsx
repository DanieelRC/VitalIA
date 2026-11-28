import { ActionForm, SubmitButton } from "@/components/form";
import { Card, PageHeader } from "@/components/ui";
import { getClinicKind, getCustomFields } from "@/lib/data";
import { Alert } from "@/components/ui";
import { createPatient } from "../actions";
import { PatientFields } from "../patient-fields";

export const metadata = { title: "Nuevo paciente" };

export default async function NewPatient() {
  const [customFields, kind] = await Promise.all([getCustomFields(), getClinicKind()]);
  const student = kind.kind === "estudiante";
  return (
    <>
      <PageHeader title={student ? "Nuevo caso clínico" : "Nuevo paciente"} subtitle={student ? "Caso ficticio para practicar. También puedes clonar uno de la biblioteca de casos." : "Crea el expediente y envía la invitación al portal."} />
      <Card>
        <ActionForm action={createPatient}>
          {student && <div className="mb-4"><Alert tone="warn">Usa solo datos ficticios: las cuentas de estudiante no deben contener información de pacientes reales.</Alert></div>}
          <PatientFields customFields={customFields} caseMode={student} />
          {!student && (
            <label className="mt-4 flex items-center gap-2 text-sm">
              <input type="checkbox" name="send_invite" defaultChecked /> Enviar invitación por correo al portal del paciente
            </label>
          )}
          <div className="mt-4"><SubmitButton>Crear expediente</SubmitButton></div>
        </ActionForm>
      </Card>
    </>
  );
}
