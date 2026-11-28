-- Cuestionario previo a la consulta: el paciente cuenta cómo le fue (la "S" del SOAP) antes de su cita.
create table if not exists preconsult_forms (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references patients on delete cascade,
  answers jsonb not null check (jsonb_typeof(answers) = 'object' and length(answers::text) <= 6000),
  created_at timestamptz not null default now()
);
create index if not exists preconsult_forms_patient on preconsult_forms (patient_id, created_at desc);
alter table preconsult_forms enable row level security;

drop policy if exists staff_all on preconsult_forms;
create policy staff_all on preconsult_forms for all to authenticated
  using (staff_of_patient(patient_id)) with check (staff_of_patient(patient_id));
drop policy if exists patient_read on preconsult_forms;
create policy patient_read on preconsult_forms for select to authenticated using (patient_id = current_patient_id());
drop policy if exists patient_insert on preconsult_forms;
create policy patient_insert on preconsult_forms for insert to authenticated with check (patient_id = current_patient_id());

-- Aviso al nutriólogo cuando el paciente llena el cuestionario
alter table staff_notifications drop constraint if exists staff_notifications_kind_check;
alter table staff_notifications add constraint staff_notifications_kind_check
  check (kind in ('alarma', 'mensaje', 'cita', 'cita_cancelada', 'foto', 'archivo', 'r24h', 'tarea', 'arco', 'activacion', 'pago', 'ia', 'preconsulta'));

create or replace function notify_preconsult() returns trigger
language plpgsql security definer set search_path = public as $$
declare p patients;
begin
  select * into p from patients where id = new.patient_id;
  if p.id is null then return new; end if;
  perform notify_staff(p.clinic_id, p.id, 'preconsulta', 'normal', p.full_name || ' llenó su cuestionario previo',
    'Ya puedes revisarlo en Pre-consulta antes de la cita.', '/consultorio/pacientes/' || p.id || '/preconsulta');
  return new;
end $$;
drop trigger if exists notify_preconsult on preconsult_forms;
create trigger notify_preconsult after insert on preconsult_forms for each row execute function notify_preconsult();

-- Reprogramar también avisa al consultorio
create or replace function notify_reschedule() returns trigger
language plpgsql security definer set search_path = public as $$
declare p patients;
begin
  if new.starts_at is not distinct from old.starts_at then return new; end if;
  select * into p from patients where id = new.patient_id;
  if p.id is null or auth.uid() is distinct from p.user_id then return new; end if;
  perform notify_staff(p.clinic_id, p.id, 'cita', 'alta', p.full_name || ' cambió el horario de su cita',
    'Nuevo horario: ' || mx_when(new.starts_at) || '. Confírmalo en la agenda.', '/consultorio/agenda');
  return new;
end $$;
drop trigger if exists notify_reschedule on appointments;
create trigger notify_reschedule after update of starts_at on appointments for each row execute function notify_reschedule();
