-- Plan Estudiante: herramientas completas solo con casos clínicos ficticios (sin portal de pacientes, sin directorio,
-- sin cobros a pacientes). La credencial de estudiante la verifica el equipo de VitalIA.

insert into plans (code, name, max_patients, price_mxn, ai_budget_usd, sort, active)
values ('estudiante', 'Estudiante', 30, 99, 1, 0, false)
on conflict (code) do nothing;

alter table clinics add column if not exists kind text not null default 'consultorio' check (kind in ('consultorio', 'estudiante'));
alter table clinics add column if not exists student_status text check (student_status in ('pendiente', 'verificada', 'rechazada'));
alter table clinics add column if not exists student_school text check (char_length(student_school) <= 160);
alter table clinics add column if not exists student_doc_path text;
alter table clinics add column if not exists student_verified_until date;
alter table clinics add column if not exists student_note text check (char_length(student_note) <= 500);

-- Expedientes de casos ficticios: nunca se vinculan a una cuenta ni se invitan
alter table patients add column if not exists is_case boolean not null default false;

create or replace function student_cases_only() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from clinics where id = new.clinic_id and kind = 'estudiante') then
    new.is_case = true;
    if new.user_id is not null then raise exception 'Las cuentas de estudiante solo manejan casos ficticios' using errcode = '42501'; end if;
  end if;
  return new;
end $$;
drop trigger if exists student_cases_only on patients;
create trigger student_cases_only before insert or update of user_id, clinic_id on patients for each row execute function student_cases_only();

-- Un estudiante no publica perfil en el directorio
create or replace function guard_student_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.published and exists (select 1 from clinics where id = new.clinic_id and kind = 'estudiante') then
    raise exception 'PERFIL_INCOMPLETO:Las cuentas de estudiante no aparecen en el directorio';
  end if;
  return new;
end $$;
drop trigger if exists guard_student_profile on clinic_profiles;
create trigger guard_student_profile before insert or update on clinic_profiles for each row execute function guard_student_profile();

-- El plan Estudiante solo lo usan cuentas de estudiante verificadas; un estudiante puede pasar a un plan profesional
create or replace function choose_plan(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c clinics; lim int; n int;
begin
  select * into c from clinics where id = current_clinic_id() and owner_id = auth.uid();
  if not found then return jsonb_build_object('ok', false, 'reason', 'owner'); end if;
  if c.status <> 'prueba' or c.trial_ends_at <= now() then return jsonb_build_object('ok', false, 'reason', 'billing'); end if;
  if p_code = 'estudiante' and c.kind <> 'estudiante' then return jsonb_build_object('ok', false, 'reason', 'plan'); end if;
  select max_patients into lim from plans where code = p_code;
  if not found then return jsonb_build_object('ok', false, 'reason', 'plan'); end if;
  select count(*) into n from patients where clinic_id = c.id and active and not is_demo;
  if lim is not null and n > lim then return jsonb_build_object('ok', false, 'reason', 'patients', 'active', n, 'max', lim); end if;
  update clinics set plan = p_code, kind = case when p_code = 'estudiante' then 'estudiante' else 'consultorio' end where id = c.id;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function choose_plan(text) from public, anon;
grant execute on function choose_plan(text) to authenticated;

-- Credenciales de estudiante: bucket privado; solo el servidor (service role) sube y lee
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('student-docs', 'student-docs', false, 5000000, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

-- Lo que la app necesita saber del consultorio actual (tipo y verificación)
create or replace function my_clinic_kind() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('kind', kind, 'student_status', student_status, 'student_verified_until', student_verified_until)
  from clinics where id = current_clinic_id();
$$;
revoke all on function my_clinic_kind() from public, anon;
grant execute on function my_clinic_kind() to authenticated;
