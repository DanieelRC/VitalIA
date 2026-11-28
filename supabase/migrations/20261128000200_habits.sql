-- Hábitos: tareas que se repiten (diario o semanal) con su registro de constancia.
-- Una tarea sin `repeat` sigue funcionando como antes (se marca una vez con done_at).

alter table patient_tasks add column if not exists repeat text check (repeat in ('diaria', 'semanal'));

create table if not exists task_checks (
  task_id uuid not null references patient_tasks on delete cascade,
  patient_id uuid not null references patients on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (task_id, day)
);
create index if not exists task_checks_patient_day on task_checks (patient_id, day desc);
alter table task_checks enable row level security;

drop policy if exists staff_all on task_checks;
create policy staff_all on task_checks for all to authenticated
  using (staff_of_patient(patient_id)) with check (staff_of_patient(patient_id));
drop policy if exists patient_read on task_checks;
create policy patient_read on task_checks for select to authenticated using (patient_id = current_patient_id());

-- El paciente marca o desmarca un hábito propio en un día (hoy o hasta 2 días atrás, por si olvidó registrarlo).
create or replace function check_habit(p_task uuid, p_day date, p_done boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  pid uuid := current_patient_id();
  today date := (now() at time zone 'America/Mexico_City')::date;
begin
  if pid is null or p_day > today or p_day < today - 2 then return false; end if;
  if not exists (select 1 from patient_tasks where id = p_task and patient_id = pid and repeat is not null) then return false; end if;
  if p_done then
    insert into task_checks (task_id, patient_id, day) values (p_task, pid, p_day) on conflict do nothing;
  else
    delete from task_checks where task_id = p_task and day = p_day and patient_id = pid;
  end if;
  return true;
end $$;

revoke all on function check_habit(uuid, date, boolean) from public, anon;
grant execute on function check_habit(uuid, date, boolean) to authenticated;
