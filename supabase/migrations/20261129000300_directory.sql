-- Directorio público de nutriólogos: perfil público, sedes, zonas a domicilio, servicios con precio,
-- solicitudes/cotizaciones de pacientes sin consultorio, vínculo y reseñas verificadas.
-- Todo es aditivo: nada se publica hasta que el nutriólogo activa su perfil (published = false por defecto).

-- ============ 1. Perfil público ============
create table if not exists clinic_profiles (
  clinic_id uuid primary key references clinics on delete cascade,
  published boolean not null default false,
  slug text unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 60),
  headline text check (char_length(headline) <= 120),
  bio text check (char_length(bio) <= 2000),
  photo_path text,
  years_experience int check (years_experience between 0 and 70),
  languages text[] not null default '{español}',
  modalities text[] not null default '{consultorio}' check (modalities <@ array['consultorio', 'domicilio', 'en_linea']),
  gender text check (gender in ('mujer', 'hombre', 'otro')),
  payment_methods text[] not null default '{efectivo}' check (payment_methods <@ array['efectivo', 'tarjeta', 'transferencia']),
  cancellation_policy text check (char_length(cancellation_policy) <= 600),
  rating_avg numeric(3, 2) not null default 0,
  rating_count int not null default 0,
  published_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists clinic_locations (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references clinics on delete cascade default current_clinic_id(),
  label text not null default 'Consultorio' check (char_length(label) <= 80),
  address text not null check (char_length(address) <= 300),
  area text check (char_length(area) <= 120),          -- colonia / alcaldía para búsquedas por texto
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  reference text check (char_length(reference) <= 300),
  parking boolean not null default false,
  accessible boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists clinic_locations_clinic on clinic_locations (clinic_id);
create index if not exists clinic_locations_latlng on clinic_locations (lat, lng);

-- Zonas a domicilio: un radio desde un punto, o una zona por nombre (colonia, alcaldía, municipio) incluida o excluida
create table if not exists clinic_service_areas (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references clinics on delete cascade default current_clinic_id(),
  kind text not null check (kind in ('radio', 'zona')),
  name text check (char_length(name) <= 120),
  include boolean not null default true,
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  radius_km numeric check (radius_km > 0 and radius_km <= 200),
  extra_fee numeric not null default 0 check (extra_fee >= 0 and extra_fee < 100000),
  days int[] check (days <@ array[0, 1, 2, 3, 4, 5, 6]),
  min_notice_hours int not null default 24 check (min_notice_hours between 0 and 720),
  notes text check (char_length(notes) <= 300),
  check (kind = 'zona' and name is not null or kind = 'radio' and lat is not null and lng is not null and radius_km is not null)
);
create index if not exists clinic_service_areas_clinic on clinic_service_areas (clinic_id);

create table if not exists clinic_services (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references clinics on delete cascade default current_clinic_id(),
  name text not null check (char_length(name) between 2 and 100),
  description text check (char_length(description) <= 500),
  modality text not null check (modality in ('consultorio', 'domicilio', 'en_linea')),
  duration_min int not null default 60 check (duration_min between 10 and 480),
  price numeric not null check (price >= 0 and price < 1000000),
  price_from boolean not null default false,
  is_first boolean not null default false,
  sessions int not null default 1 check (sessions between 1 and 52),
  promo_price numeric check (promo_price >= 0),
  promo_until date,
  active boolean not null default true,
  sort int not null default 0
);
create index if not exists clinic_services_clinic on clinic_services (clinic_id, sort);

alter table clinic_profiles enable row level security;
alter table clinic_locations enable row level security;
alter table clinic_service_areas enable row level security;
alter table clinic_services enable row level security;
do $$ declare t text; begin
  foreach t in array array['clinic_profiles', 'clinic_locations', 'clinic_service_areas', 'clinic_services'] loop
    execute format('drop policy if exists staff_all on %I', t);
    execute format('create policy staff_all on %I for all to authenticated using (is_staff() and clinic_id = current_clinic_id()) with check (is_staff() and clinic_id = current_clinic_id())', t);
  end loop;
end $$;

-- Fotos públicas del perfil (bucket público; solo el consultorio escribe en su carpeta)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('public-profiles', 'public-profiles', true, 3000000, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
drop policy if exists public_profiles_write on storage.objects;
create policy public_profiles_write on storage.objects for all to authenticated
  using (bucket_id = 'public-profiles' and public.is_staff() and (storage.foldername(name))[1] = public.current_clinic_id()::text)
  with check (bucket_id = 'public-profiles' and public.is_staff() and (storage.foldername(name))[1] = public.current_clinic_id()::text);

-- ============ 2. Historial de vínculos paciente ↔ consultorio (para reseñas aun después de cambiar de nutriólogo) ============
create table if not exists patient_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  clinic_id uuid not null references clinics on delete cascade,
  patient_id uuid references patients on delete set null,
  linked_at timestamptz not null default now(),
  unlinked_at timestamptz
);
create index if not exists patient_links_user on patient_links (user_id, clinic_id);
alter table patient_links enable row level security;
drop policy if exists own_links on patient_links;
create policy own_links on patient_links for select to authenticated using (user_id = auth.uid());

insert into patient_links (user_id, clinic_id, patient_id, linked_at)
select p.user_id, p.clinic_id, p.id, p.created_at from patients p
where p.user_id is not null and not exists (select 1 from patient_links l where l.patient_id = p.id);

create or replace function track_patient_link() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.user_id is not null and (tg_op = 'INSERT' or old.user_id is distinct from new.user_id) then
    insert into patient_links (user_id, clinic_id, patient_id) values (new.user_id, new.clinic_id, new.id);
  end if;
  if tg_op = 'UPDATE' and old.user_id is not null and new.user_id is distinct from old.user_id then
    update patient_links set unlinked_at = now() where patient_id = old.id and user_id = old.user_id and unlinked_at is null;
  end if;
  return new;
end $$;
drop trigger if exists track_patient_link on patients;
create trigger track_patient_link after insert or update of user_id on patients for each row execute function track_patient_link();
revoke all on function track_patient_link() from public, anon, authenticated;

-- El guardián de identidad permite el cambio solo dentro de las funciones de vínculo (marca local de la transacción)
alter table patients add column if not exists former_email text;
create or replace function guard_patient_identity() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or current_setting('vitalia.link_change', true) = '1' then return new; end if;
  if new.user_id is distinct from old.user_id then
    raise exception 'La cuenta vinculada al expediente no se puede cambiar' using errcode = '42501';
  end if;
  if old.user_id is not null and lower(new.email) <> lower(old.email) then
    raise exception 'El paciente ya activó su cuenta: su correo no se puede cambiar desde aquí' using errcode = '42501';
  end if;
  return new;
end $$;

-- ============ 3. Solicitudes y cotizaciones ============
create table if not exists consult_requests (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references clinics on delete cascade,
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  modality text not null check (modality in ('consultorio', 'domicilio', 'en_linea')),
  service_ids uuid[] not null default '{}',
  location_id uuid references clinic_locations on delete set null,
  address text check (char_length(address) <= 300),
  area text check (char_length(area) <= 120),
  preferred_start timestamptz,
  quote jsonb not null default '{}',          -- desglose calculado al enviar (servicios, costo de zona, total)
  quote_total numeric not null default 0 check (quote_total >= 0),
  patient_name text not null check (char_length(patient_name) between 2 and 120),
  phone text check (char_length(phone) <= 30),
  age int check (age between 0 and 120),
  goal text check (char_length(goal) <= 300),
  message text check (char_length(message) <= 1000),
  status text not null default 'enviada' check (status in ('enviada', 'contrapropuesta', 'aceptada', 'rechazada', 'cancelada')),
  final_price numeric check (final_price >= 0),
  final_start timestamptz,
  reply text check (char_length(reply) <= 1000),
  patient_id uuid references patients on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists consult_requests_clinic on consult_requests (clinic_id, created_at desc);
create index if not exists consult_requests_user on consult_requests (user_id, created_at desc);
alter table consult_requests enable row level security;
drop policy if exists own_read on consult_requests;
create policy own_read on consult_requests for select to authenticated using (user_id = auth.uid());
-- El paciente no lee clinic_profiles (RLS de staff): la verificación de «publicado» va en una función
create or replace function clinic_published(p_clinic uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from clinic_profiles where clinic_id = p_clinic and published) and clinic_is_active(p_clinic);
$$;
revoke all on function clinic_published(uuid) from public, anon;
grant execute on function clinic_published(uuid) to authenticated;
drop policy if exists own_insert on consult_requests;
create policy own_insert on consult_requests for insert to authenticated
  with check (user_id = auth.uid() and status = 'enviada' and patient_id is null and final_price is null and clinic_published(clinic_id));
drop policy if exists staff_read on consult_requests;
create policy staff_read on consult_requests for select to authenticated using (is_staff() and clinic_id = current_clinic_id());

-- Freno anti-spam: máximo 5 solicitudes por persona al día y 1 abierta por consultorio
create or replace function limit_requests() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from consult_requests where user_id = new.user_id and created_at > now() - interval '1 day') >= 5 then
    raise exception 'SOLICITUD_LIMITE' using errcode = 'P0001';
  end if;
  if exists (select 1 from consult_requests where user_id = new.user_id and clinic_id = new.clinic_id and status in ('enviada', 'contrapropuesta')) then
    raise exception 'SOLICITUD_ABIERTA' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists limit_requests on consult_requests;
create trigger limit_requests before insert on consult_requests for each row execute function limit_requests();

alter table staff_notifications drop constraint if exists staff_notifications_kind_check;
alter table staff_notifications add constraint staff_notifications_kind_check
  check (kind in ('alarma', 'mensaje', 'cita', 'cita_cancelada', 'foto', 'archivo', 'r24h', 'tarea', 'arco', 'activacion', 'pago', 'ia', 'preconsulta', 'solicitud', 'resena'));

create or replace function notify_request() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into staff_notifications (clinic_id, kind, priority, title, body, url)
  values (new.clinic_id, 'solicitud', 'alta', 'Nueva solicitud de consulta: ' || left(new.patient_name, 80),
          left(coalesce(new.goal, new.message, 'Sin mensaje'), 300), '/consultorio/solicitudes');
  return new;
end $$;
drop trigger if exists notify_request on consult_requests;
create trigger notify_request after insert on consult_requests for each row execute function notify_request();

-- El nutriólogo responde: contrapropuesta, rechazo (sin vincular)
create or replace function respond_request(p_id uuid, p_status text, p_price numeric, p_start timestamptz, p_reply text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() or p_status not in ('contrapropuesta', 'rechazada') then return false; end if;
  update consult_requests set status = p_status, final_price = p_price, final_start = p_start, reply = left(p_reply, 1000), updated_at = now()
  where id = p_id and clinic_id = current_clinic_id() and status in ('enviada', 'contrapropuesta');
  return found;
end $$;
revoke all on function respond_request(uuid, text, numeric, timestamptz, text) from public, anon;
grant execute on function respond_request(uuid, text, numeric, timestamptz, text) to authenticated;

-- El paciente cancela su solicitud abierta
create or replace function cancel_my_request(p_id uuid) returns boolean
language sql security definer set search_path = public as $$
  update consult_requests set status = 'cancelada', updated_at = now()
  where id = p_id and user_id = auth.uid() and status in ('enviada', 'contrapropuesta') returning true;
$$;
revoke all on function cancel_my_request(uuid) from public, anon;
grant execute on function cancel_my_request(uuid) to authenticated;

-- Aceptar: crea (o reactiva) el expediente del paciente con su cuenta, respeta el límite del plan y agenda la cita
create or replace function accept_request(p_id uuid, p_price numeric, p_start timestamptz, p_minutes int, p_reply text) returns uuid
language plpgsql security definer set search_path = public as $$
declare r consult_requests; mail text; pid uuid; other uuid;
begin
  if not is_staff() then raise exception 'No autorizado' using errcode = '42501'; end if;
  select * into r from consult_requests where id = p_id and clinic_id = current_clinic_id() and status in ('enviada', 'contrapropuesta') for update;
  if r.id is null then raise exception 'Solicitud no disponible'; end if;
  select email into mail from auth.users where id = r.user_id;
  if mail is null then raise exception 'La cuenta del paciente ya no existe'; end if;
  -- Un paciente está vinculado a un solo consultorio a la vez
  select id into other from patients where user_id = r.user_id and clinic_id <> r.clinic_id;
  if other is not null then raise exception 'VINCULADO_OTRO' using errcode = 'P0001'; end if;
  perform set_config('vitalia.link_change', '1', true);
  select id into pid from patients where lower(email) = lower(mail) and clinic_id = r.clinic_id;
  if pid is null and exists (select 1 from patients where lower(email) = lower(mail)) then raise exception 'VINCULADO_OTRO' using errcode = 'P0001'; end if;
  if pid is null then
    insert into patients (clinic_id, full_name, email, phone, user_id, goal, active)
    values (r.clinic_id, r.patient_name, mail, r.phone, r.user_id, r.goal, true) returning id into pid;
  else
    update patients set user_id = r.user_id, active = true where id = pid;
  end if;
  if p_start is not null then
    insert into appointments (clinic_id, patient_id, starts_at, ends_at, status, reason)
    values (r.clinic_id, pid, p_start, p_start + make_interval(mins => greatest(coalesce(p_minutes, 60), 15)), 'confirmada', 'Primera consulta (solicitud del directorio)');
  end if;
  update consult_requests set status = 'aceptada', patient_id = pid, final_price = coalesce(p_price, r.quote_total), final_start = p_start,
         reply = left(p_reply, 1000), updated_at = now() where id = p_id;
  return pid;
end $$;
revoke all on function accept_request(uuid, numeric, timestamptz, int, text) from public, anon;
grant execute on function accept_request(uuid, numeric, timestamptz, int, text) to authenticated;

-- El paciente termina el vínculo: el expediente se queda con el consultorio (NOM-004) y su correo se libera
create or replace function end_my_link() returns boolean
language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  select id into pid from patients where user_id = auth.uid();
  if pid is null then return false; end if;
  perform set_config('vitalia.link_change', '1', true);
  update patients set user_id = null, active = false, former_email = email, email = 'desvinculado+' || id || '@vitalia.invalid' where id = pid;
  update appointments set status = 'cancelada' where patient_id = pid and starts_at > now() and status in ('solicitada', 'confirmada');
  return true;
end $$;
revoke all on function end_my_link() from public, anon;
grant execute on function end_my_link() to authenticated;

-- ============ 4. Reseñas verificadas ============
alter table platform_settings add column if not exists review_min_days int not null default 30 check (review_min_days between 0 and 365);

create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references clinics on delete cascade,
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  rating int not null check (rating between 1 and 5),
  trato int check (trato between 1 and 5),
  claridad int check (claridad between 1 and 5),
  resultados int check (resultados between 1 and 5),
  puntualidad int check (puntualidad between 1 and 5),
  comment text check (char_length(comment) <= 1500),
  reply text check (char_length(reply) <= 1000),
  replied_at timestamptz,
  status text not null default 'publicada' check (status in ('publicada', 'oculta', 'reportada')),
  report_reason text check (char_length(report_reason) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, user_id)
);
create index if not exists reviews_clinic on reviews (clinic_id, status, created_at desc);
alter table reviews enable row level security;

-- ¿Puede calificar? Tuvo vínculo con el consultorio, al menos una cita completada y N días desde la primera
create or replace function can_review(p_clinic uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from patient_links l join appointments a on a.patient_id = l.patient_id
    where l.user_id = auth.uid() and l.clinic_id = p_clinic and a.status = 'completada'
    group by l.user_id
    having min(a.starts_at) <= now() - make_interval(days => (select review_min_days from platform_settings limit 1))
  );
$$;
revoke all on function can_review(uuid) from public, anon;
grant execute on function can_review(uuid) to authenticated;

drop policy if exists own_read on reviews;
create policy own_read on reviews for select to authenticated using (user_id = auth.uid());
drop policy if exists own_insert on reviews;
create policy own_insert on reviews for insert to authenticated
  with check (user_id = auth.uid() and status = 'publicada' and reply is null and can_review(clinic_id));
drop policy if exists own_update on reviews;
create policy own_update on reviews for update to authenticated
  using (user_id = auth.uid() and status <> 'oculta') with check (user_id = auth.uid() and status <> 'oculta');
drop policy if exists staff_read on reviews;
create policy staff_read on reviews for select to authenticated using (is_staff() and clinic_id = current_clinic_id());

-- El paciente edita su reseña sin tocar la respuesta ni el estado de moderación
create or replace function guard_review() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('vitalia.review_staff', true) = '1' then new.updated_at = now(); return new; end if;
  new.reply = old.reply; new.replied_at = old.replied_at; new.report_reason = old.report_reason;
  new.status = case when old.status = 'reportada' then 'reportada' else 'publicada' end;
  new.clinic_id = old.clinic_id; new.user_id = old.user_id; new.updated_at = now();
  return new;
end $$;
drop trigger if exists guard_review on reviews;
create trigger guard_review before update on reviews for each row execute function guard_review();

-- El nutriólogo responde o reporta (no puede borrar ni editar la reseña)
create or replace function reply_review(p_id uuid, p_reply text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then return false; end if;
  perform set_config('vitalia.review_staff', '1', true);
  update reviews set reply = nullif(left(trim(p_reply), 1000), ''), replied_at = now() where id = p_id and clinic_id = current_clinic_id();
  return found;
end $$;
create or replace function report_review(p_id uuid, p_reason text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then return false; end if;
  perform set_config('vitalia.review_staff', '1', true);
  update reviews set status = 'reportada', report_reason = left(p_reason, 500) where id = p_id and clinic_id = current_clinic_id() and status = 'publicada';
  return found;
end $$;
revoke all on function reply_review(uuid, text) from public, anon;
revoke all on function report_review(uuid, text) from public, anon;
grant execute on function reply_review(uuid, text) to authenticated;
grant execute on function report_review(uuid, text) to authenticated;

-- Promedio y conteo materializados (solo reseñas visibles: publicadas o reportadas en revisión)
create or replace function refresh_rating() returns trigger
language plpgsql security definer set search_path = public as $$
declare c uuid := coalesce(new.clinic_id, old.clinic_id);
begin
  insert into clinic_profiles (clinic_id) values (c) on conflict do nothing;
  update clinic_profiles set
    rating_avg = coalesce((select round(avg(rating)::numeric, 2) from reviews where clinic_id = c and status <> 'oculta'), 0),
    rating_count = (select count(*) from reviews where clinic_id = c and status <> 'oculta')
  where clinic_id = c;
  return null;
end $$;
drop trigger if exists refresh_rating on reviews;
create trigger refresh_rating after insert or update or delete on reviews for each row execute function refresh_rating();

create or replace function notify_review() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into staff_notifications (clinic_id, kind, priority, title, body, url)
  values (new.clinic_id, 'resena', 'normal', 'Nueva reseña: ' || new.rating || ' de 5', left(coalesce(new.comment, ''), 300), '/consultorio/perfil-publico#resenas');
  return new;
end $$;
drop trigger if exists notify_review on reviews;
create trigger notify_review after insert on reviews for each row execute function notify_review();

-- ============ 5. Lectura pública (anon y autenticados) ============
-- Nombre abreviado para reseñas públicas: «Ana L.»
create or replace function short_name(full_name text) returns text
language sql immutable as $$
  select coalesce(nullif(split_part(trim(full_name), ' ', 1), ''), 'Paciente')
    || coalesce(' ' || nullif(left(split_part(trim(full_name), ' ', 2), 1), '') || '.', '');
$$;

create or replace function haversine_km(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision) returns double precision
language sql immutable as $$
  select 6371 * 2 * asin(sqrt(sin(radians(lat2 - lat1) / 2) ^ 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(radians(lng2 - lng1) / 2) ^ 2));
$$;

-- Búsqueda del directorio. Solo perfiles publicados de consultorios con suscripción activa.
create or replace function public_directory(
  p_lat double precision default null, p_lng double precision default null, p_radius_km numeric default null,
  p_area text default null, p_specialty text default null, p_modality text default null, p_home_here boolean default false,
  p_max_price numeric default null, p_min_rating numeric default null, p_gender text default null, p_card boolean default false,
  p_language text default null, p_q text default null, p_sort text default 'rating', p_limit int default 30, p_offset int default 0
) returns jsonb
language sql stable security definer set search_path = public as $$
  with base as (
    select cp.*, cs.name as clinic_name, cs.nutritionist_name, cs.license, cs.specialties,
      (select min(haversine_km(p_lat, p_lng, l.lat, l.lng)) from clinic_locations l where l.clinic_id = cp.clinic_id and p_lat is not null) as distance_km,
      (select min(coalesce(case when s.promo_until >= current_date then s.promo_price end, s.price)) from clinic_services s
         where s.clinic_id = cp.clinic_id and s.active and (s.is_first or not exists (select 1 from clinic_services f where f.clinic_id = cp.clinic_id and f.active and f.is_first))) as first_price,
      (p_lat is not null and exists (select 1 from clinic_service_areas a where a.clinic_id = cp.clinic_id and a.kind = 'radio' and a.include
                                     and haversine_km(p_lat, p_lng, a.lat, a.lng) <= a.radius_km))
      or (p_area is not null and exists (select 1 from clinic_service_areas a where a.clinic_id = cp.clinic_id and a.kind = 'zona' and a.include and p_area ilike '%' || a.name || '%')) as home_here,
      (p_area is not null and exists (select 1 from clinic_service_areas a where a.clinic_id = cp.clinic_id and a.kind = 'zona' and not a.include and p_area ilike '%' || a.name || '%')) as home_excluded,
      (select array_agg(distinct l.area) from clinic_locations l where l.clinic_id = cp.clinic_id and l.area is not null) as areas
    from clinic_profiles cp
    join clinic_settings cs on cs.clinic_id = cp.clinic_id
    where cp.published and clinic_is_active(cp.clinic_id)
  ), filtered as (
    select b.*, (5 * 4.0 + b.rating_avg * b.rating_count) / (5 + b.rating_count) as score,
      (b.home_here and not b.home_excluded) as home_ok
    from base b
    where (p_specialty is null or p_specialty = any(b.specialties))
      and (p_modality is null or p_modality = any(b.modalities))
      and (not p_home_here or ('domicilio' = any(b.modalities) and b.home_here and not b.home_excluded))
      and (p_max_price is null or b.first_price <= p_max_price)
      and (p_min_rating is null or b.rating_avg >= p_min_rating)
      and (p_gender is null or b.gender = p_gender)
      and (not p_card or 'tarjeta' = any(b.payment_methods))
      and (p_language is null or p_language = any(b.languages))
      and (p_radius_km is null or p_lat is null or b.distance_km <= p_radius_km or (b.home_here and not b.home_excluded) or 'en_linea' = any(b.modalities))
      and (p_q is null or concat_ws(' ', b.clinic_name, b.nutritionist_name, b.headline, b.bio, array_to_string(b.areas, ' ')) ilike '%' || p_q || '%')
  )
  select jsonb_build_object(
    'total', (select count(*) from filtered),
    'items', coalesce((select jsonb_agg(x) from (
      select clinic_id, slug, clinic_name, nutritionist_name, headline, photo_path, specialties, modalities, languages, gender, payment_methods,
             rating_avg, rating_count, round(score::numeric, 3) as score, first_price, round(distance_km::numeric, 1) as distance_km, home_ok, areas,
             (license is not null) as has_license,
             (select jsonb_agg(jsonb_build_object('lat', l.lat, 'lng', l.lng, 'label', l.label)) from clinic_locations l where l.clinic_id = f.clinic_id) as locations
      from filtered f
      order by
        case when p_sort = 'distance' then distance_km end asc nulls last,
        case when p_sort = 'price' then first_price end asc nulls last,
        case when p_sort = 'reviews' then rating_count end desc,
        score desc, rating_count desc, published_at asc
      limit least(greatest(p_limit, 1), 60) offset greatest(p_offset, 0)
    ) x), '[]'::jsonb)
  );
$$;
grant execute on function public_directory to anon, authenticated;

-- Perfil completo por slug: datos públicos, sedes, zonas, servicios, horario y reseñas visibles
create or replace function public_profile(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'profile', to_jsonb(cp) - 'updated_at',
    'clinic', jsonb_build_object('name', cs.name, 'nutritionist_name', cs.nutritionist_name, 'license', cs.license, 'specialties', cs.specialties, 'phone', null),
    'locations', coalesce((select jsonb_agg(to_jsonb(l) - 'created_at' - 'clinic_id') from clinic_locations l where l.clinic_id = cp.clinic_id), '[]'),
    'areas', coalesce((select jsonb_agg(to_jsonb(a) - 'clinic_id') from clinic_service_areas a where a.clinic_id = cp.clinic_id), '[]'),
    'services', coalesce((select jsonb_agg(to_jsonb(s) - 'clinic_id' order by s.sort, s.price) from clinic_services s where s.clinic_id = cp.clinic_id and s.active), '[]'),
    'availability', coalesce((select jsonb_agg(jsonb_build_object('weekday', v.weekday, 'start_time', v.start_time, 'end_time', v.end_time, 'slot_minutes', v.slot_minutes))
                              from availability v where v.clinic_id = cp.clinic_id), '[]'),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'rating', r.rating, 'trato', r.trato, 'claridad', r.claridad, 'resultados', r.resultados,
                                 'puntualidad', r.puntualidad, 'comment', r.comment, 'reply', r.reply, 'created_at', r.created_at,
                                 'author', short_name(coalesce((select full_name from profiles where id = r.user_id), 'Paciente'))) order by r.created_at desc)
                         from reviews r where r.clinic_id = cp.clinic_id and r.status <> 'oculta'), '[]')
  )
  from clinic_profiles cp join clinic_settings cs on cs.clinic_id = cp.clinic_id
  where cp.slug = p_slug and cp.published and clinic_is_active(cp.clinic_id);
$$;
grant execute on function public_profile(text) to anon, authenticated;

-- Horarios ocupados de un consultorio publicado (solo inicio y fin, sin datos del paciente)
create or replace function public_busy(p_clinic uuid, p_from timestamptz, p_to timestamptz)
returns table (starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = public as $$
  select a.starts_at, a.ends_at from appointments a
  where a.clinic_id = p_clinic and a.status <> 'cancelada' and a.starts_at < least(p_to, p_from + interval '45 days') and a.ends_at > p_from
    and exists (select 1 from clinic_profiles cp where cp.clinic_id = p_clinic and cp.published);
$$;
grant execute on function public_busy(uuid, timestamptz, timestamptz) to anon, authenticated;

-- Slugs publicados para el sitemap
create or replace function public_slugs() returns table (slug text, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select cp.slug, cp.updated_at from clinic_profiles cp where cp.published and clinic_is_active(cp.clinic_id);
$$;
grant execute on function public_slugs() to anon, authenticated;

-- Publicar exige slug, foto o bio y al menos una sede, zona o modalidad en línea, y un servicio
create or replace function guard_publish() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.published and not coalesce(old.published, false) then
    if new.slug is null or coalesce(new.bio, '') = '' then raise exception 'PERFIL_INCOMPLETO:Agrega una dirección web y tu presentación'; end if;
    if not exists (select 1 from clinic_services where clinic_id = new.clinic_id and active) then raise exception 'PERFIL_INCOMPLETO:Agrega al menos un servicio con precio'; end if;
    if 'consultorio' = any(new.modalities) and not exists (select 1 from clinic_locations where clinic_id = new.clinic_id) then raise exception 'PERFIL_INCOMPLETO:Agrega la dirección de tu consultorio'; end if;
    if 'domicilio' = any(new.modalities) and not exists (select 1 from clinic_service_areas where clinic_id = new.clinic_id and include) then raise exception 'PERFIL_INCOMPLETO:Define al menos una zona a domicilio'; end if;
    new.published_at = coalesce(new.published_at, now());
  end if;
  new.updated_at = now();
  return new;
end $$;
drop trigger if exists guard_publish on clinic_profiles;
create trigger guard_publish before insert or update on clinic_profiles for each row execute function guard_publish();

-- ============ 6. Cuenta del paciente: sus solicitudes y los consultorios que puede calificar ============
create or replace function my_requests() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'status', r.status, 'modality', r.modality, 'quote_total', r.quote_total, 'quote', r.quote, 'preferred_start', r.preferred_start,
    'final_price', r.final_price, 'final_start', r.final_start, 'reply', r.reply, 'created_at', r.created_at,
    'clinic', coalesce(cs.nutritionist_name, cs.name), 'slug', cp.slug) order by r.created_at desc), '[]')
  from consult_requests r join clinic_settings cs on cs.clinic_id = r.clinic_id left join clinic_profiles cp on cp.clinic_id = r.clinic_id
  where r.user_id = auth.uid();
$$;
revoke all on function my_requests() from public, anon;
grant execute on function my_requests() to authenticated;

create or replace function my_review_targets() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'clinic_id', x.clinic_id, 'clinic', coalesce(cs.nutritionist_name, cs.name), 'slug', cp.slug, 'can_review', can_review(x.clinic_id),
    'review', (select to_jsonb(rv) - 'user_id' from reviews rv where rv.clinic_id = x.clinic_id and rv.user_id = auth.uid()))), '[]')
  from (select distinct clinic_id from patient_links where user_id = auth.uid()) x
  join clinic_settings cs on cs.clinic_id = x.clinic_id left join clinic_profiles cp on cp.clinic_id = x.clinic_id;
$$;
revoke all on function my_review_targets() from public, anon;
grant execute on function my_review_targets() to authenticated;

-- Moderación (solo el servidor con service role, desde /admin): publicar u ocultar una reseña
create or replace function moderate_review(p_id uuid, p_status text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if p_status not in ('publicada', 'oculta') then return false; end if;
  perform set_config('vitalia.review_staff', '1', true);
  update reviews set status = p_status where id = p_id;
  return found;
end $$;
revoke all on function moderate_review(uuid, text) from public, anon, authenticated;
grant execute on function moderate_review(uuid, text) to service_role;
