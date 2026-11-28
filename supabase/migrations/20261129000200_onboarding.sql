-- Tutorial guiado: progreso por usuario (sincronizado entre dispositivos) y paciente de ejemplo.

alter table profiles add column if not exists onboarding jsonb not null default '{}';

-- Cada usuario actualiza solo su propio progreso del tutorial (no su rol ni su consultorio)
create or replace function set_onboarding(p_patch jsonb) returns jsonb
language sql security definer set search_path = public as $$
  update profiles set onboarding = onboarding || coalesce(p_patch, '{}') where id = auth.uid() returning onboarding;
$$;
revoke all on function set_onboarding(jsonb) from public, anon;
grant execute on function set_onboarding(jsonb) to authenticated;

-- Paciente de ejemplo con datos ficticios: no cuenta para el límite del plan ni se puede invitar al portal
alter table patients add column if not exists is_demo boolean not null default false;

create or replace function enforce_patient_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare lim int; n int;
begin
  if not new.active or new.is_demo then return new; end if;
  if tg_op = 'UPDATE' and old.active and not old.is_demo and old.clinic_id = new.clinic_id then return new; end if;
  if not clinic_is_active(new.clinic_id) then raise exception 'PLAN_INACTIVO'; end if;
  select p.max_patients into lim from clinics c join plans p on p.code = c.plan where c.id = new.clinic_id;
  if lim is null then return new; end if;
  perform pg_advisory_xact_lock(hashtext('patients:' || new.clinic_id::text));
  select count(*) into n from patients where clinic_id = new.clinic_id and active and not is_demo and id <> new.id;
  if n >= lim then raise exception 'PLAN_LIMITE:%', lim; end if;
  return new;
end $$;
drop trigger if exists patient_limit on patients;
create trigger patient_limit before insert or update of active, clinic_id, is_demo on patients
  for each row execute function enforce_patient_limit();
revoke all on function enforce_patient_limit() from public, anon, authenticated;

-- Un paciente de ejemplo nunca se vincula a una cuenta
create or replace function guard_demo_patient() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.is_demo and new.user_id is not null then raise exception 'El paciente de ejemplo no puede tener cuenta' using errcode = '42501'; end if;
  return new;
end $$;
drop trigger if exists guard_demo_patient on patients;
create trigger guard_demo_patient before insert or update of user_id, is_demo on patients
  for each row execute function guard_demo_patient();
