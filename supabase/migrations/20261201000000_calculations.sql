-- Cálculos guardados desde la calculadora (con o sin paciente). Solo el personal del consultorio los ve.

create table if not exists calculations (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null default current_clinic_id() references clinics on delete cascade,
  patient_id uuid references patients on delete set null,
  kind text not null check (kind in ('cuerpo', 'energia', 'macros', 'ejercicio', 'fuerza', 'somatotipo', 'embarazo', 'deporte', 'formula')),
  title text not null check (length(title) between 1 and 120),
  inputs jsonb not null default '{}',
  results jsonb not null default '{}',
  note text check (length(note) <= 2000),
  created_by uuid references auth.users default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (pg_column_size(inputs) < 200000 and pg_column_size(results) < 200000)
);
create index if not exists calculations_clinic on calculations (clinic_id, created_at desc);
create index if not exists calculations_patient on calculations (patient_id, kind, created_at desc);

alter table calculations enable row level security;
drop policy if exists staff_all on calculations;
create policy staff_all on calculations for all to authenticated
  using (is_staff() and clinic_id = current_clinic_id())
  with check (is_staff() and clinic_id = current_clinic_id() and (patient_id is null or staff_of_patient(patient_id)));
