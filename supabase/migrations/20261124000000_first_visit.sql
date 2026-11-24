-- Primera consulta completa: alimentos rechazados, vigencia del plan, actividad física libre y tareas del paciente.

-- ============ Alimentos rechazados ============
-- [{food, mode: 'evitar'|'reducir', max_week}] · los fija el nutriólogo; el menú cíclico los respeta
alter table patients add column food_aversions jsonb not null default '[]'
  check (jsonb_typeof(food_aversions) = 'array' and pg_column_size(food_aversions) <= 8000);

-- El paciente los necesita para ocultar recetas y alimentos en su portal (solo lectura)
drop view my_patient;
create view my_patient with (security_barrier = true) as
  select id, user_id, full_name, email, birth_date, sex, goal, pathologies, allergies, privacy_accepted_at, target_weight_kg, food_aversions
  from patients where user_id = auth.uid();
revoke all on my_patient from public, anon, authenticated;
grant select on my_patient to authenticated;

-- ============ Vigencia del plan ============
alter table meal_plans add column end_date date;
alter table meal_plans add constraint meal_plans_vigencia check (end_date is null or start_date is null or end_date >= start_date);

-- ============ Actividad física sin rutina del catálogo ============
alter table patient_routines alter column routine_id drop not null;
alter table patient_routines add column activity text check (activity is null or length(activity) <= 1000);
alter table patient_routines add constraint patient_routines_rutina_o_texto check (routine_id is not null or activity is not null);

-- ============ Comentarios de medidas (claves dentro de jsonb) ============
comment on column anthropometry.circumferences is 'cm: cintura, cadera, brazo (relajado), brazo_contraido, pantorrilla, muslo (medio), muslo_superior, cuello, muneca';
comment on column anthropometry.skinfolds is 'mm: triceps, biceps, subescapular, suprailiaco (cresta ilíaca), supraespinal, abdominal, muslo, pecho, axilar, pantorrilla';
comment on column anthropometry.diameters is 'cm: humero (biepicondíleo), codo, femur, muneca';

-- ============ Tareas del paciente ============
create table patient_tasks (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references patients on delete cascade,
  title text not null check (length(title) between 2 and 200),
  details text check (details is null or length(details) <= 2000),
  due_date date,
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index on patient_tasks (patient_id, created_at desc);
alter table patient_tasks enable row level security;
create policy staff_all on patient_tasks for all to authenticated
  using (staff_of_patient(patient_id)) with check (staff_of_patient(patient_id));
create policy patient_read on patient_tasks for select to authenticated using (patient_id = current_patient_id());
revoke all on patient_tasks from anon;

-- El paciente solo puede marcar o desmarcar sus tareas (no cambiar título, detalle ni fecha)
create function set_task_done(p_task uuid, p_done boolean) returns void
language sql security definer set search_path = public as $$
  update patient_tasks set done_at = case when p_done then now() else null end
  where id = p_task and patient_id = current_patient_id();
$$;
revoke all on function set_task_done(uuid, boolean) from public, anon;
grant execute on function set_task_done(uuid, boolean) to authenticated;
