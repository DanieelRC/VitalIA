-- Soporte nutricional enteral y parenteral: órdenes (propuesta de cálculo del nutriólogo) y seguimiento diario.
-- Solo el personal del consultorio; el paciente no los ve en su portal.

create table if not exists nutrition_support_orders (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references patients on delete cascade,
  route text not null check (route in ('enteral', 'parenteral', 'mixta')),
  status text not null default 'activa' check (status in ('activa', 'suspendida', 'terminada')),
  started_on date not null default current_date,
  ended_on date,
  weight_kg numeric not null check (weight_kg > 0 and weight_kg < 400),
  goals jsonb not null,        -- {kcal, protein_g, fluid_ml}
  enteral jsonb,               -- datos capturados de la parte enteral
  parenteral jsonb,            -- datos capturados de la parte parenteral
  computed jsonb not null,     -- resultados del cálculo al guardar (volumen, velocidad, GIR, osmolaridad, alertas…)
  notes text,
  created_by uuid references auth.users default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists nutrition_support_orders_patient on nutrition_support_orders (patient_id, started_on desc);

create table if not exists nutrition_support_logs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references nutrition_support_orders on delete cascade,
  patient_id uuid not null references patients on delete cascade,
  day date not null,
  delivered_ml numeric check (delivered_ml >= 0 and delivered_ml < 10000),
  residual_ml numeric check (residual_ml >= 0 and residual_ml < 5000),
  tolerance text[] not null default '{}',
  glucose numeric check (glucose > 0 and glucose < 1000),
  notes text,
  created_at timestamptz not null default now(),
  unique (order_id, day)
);
create index if not exists nutrition_support_logs_order on nutrition_support_logs (order_id, day);

alter table nutrition_support_orders enable row level security;
alter table nutrition_support_logs enable row level security;
drop policy if exists staff_all on nutrition_support_orders;
create policy staff_all on nutrition_support_orders for all to authenticated
  using (staff_of_patient(patient_id)) with check (staff_of_patient(patient_id));
drop policy if exists staff_all on nutrition_support_logs;
create policy staff_all on nutrition_support_logs for all to authenticated
  using (staff_of_patient(patient_id)) with check (staff_of_patient(patient_id)
    and exists (select 1 from nutrition_support_orders o where o.id = order_id and o.patient_id = nutrition_support_logs.patient_id));
