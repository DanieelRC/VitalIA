-- Centro de notificaciones del nutriólogo: todo lo que hace el paciente (o pasa en el consultorio) queda
-- registrado aquí para que no se pierda. Las crean solo los disparadores y el servidor; el personal las lee y las marca.

create table staff_notifications (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references clinics on delete cascade,
  patient_id uuid references patients on delete cascade,
  kind text not null check (kind in ('alarma', 'mensaje', 'cita', 'cita_cancelada', 'foto', 'archivo', 'r24h', 'tarea', 'arco', 'activacion', 'pago', 'ia')),
  priority text not null default 'normal' check (priority in ('urgente', 'alta', 'normal')),
  title text not null check (char_length(title) <= 200),
  body text check (body is null or char_length(body) <= 500),
  url text check (url is null or url like '/consultorio%'),
  count int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  read_at timestamptz
);
create index on staff_notifications (clinic_id, updated_at desc);
create index staff_notifications_unread on staff_notifications (clinic_id) where read_at is null;

alter table staff_notifications enable row level security;
create policy staff_read on staff_notifications for select to authenticated using (is_staff() and clinic_id = current_clinic_id());
create policy staff_mark on staff_notifications for update to authenticated
  using (is_staff() and clinic_id = current_clinic_id()) with check (is_staff() and clinic_id = current_clinic_id());
revoke all on staff_notifications from anon;
-- El personal solo puede cambiar read_at (no el contenido)
revoke update on staff_notifications from authenticated;
grant update (read_at) on staff_notifications to authenticated;

-- Crea un aviso o, si ya hay uno sin leer del mismo tipo y paciente, lo agrupa (cuenta +1 y sube al inicio)
create function notify_staff(p_clinic uuid, p_patient uuid, p_kind text, p_priority text, p_title text, p_body text, p_url text)
returns void language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_clinic is null then return; end if;
  select id into v_id from staff_notifications
    where clinic_id = p_clinic and kind = p_kind and patient_id is not distinct from p_patient and read_at is null
    order by updated_at desc limit 1 for update;
  if v_id is not null then
    update staff_notifications set count = count + 1, title = left(p_title, 200), body = left(p_body, 500), url = p_url, updated_at = now(),
      priority = case when p_priority = 'urgente' or priority = 'urgente' then 'urgente'
                      when p_priority = 'alta' or priority = 'alta' then 'alta' else 'normal' end
    where id = v_id;
  else
    insert into staff_notifications (clinic_id, patient_id, kind, priority, title, body, url)
    values (p_clinic, p_patient, p_kind, p_priority, left(p_title, 200), left(p_body, 500), p_url);
  end if;
end $$;
revoke all on function notify_staff(uuid, uuid, text, text, text, text, text) from public, anon, authenticated;
grant execute on function notify_staff(uuid, uuid, text, text, text, text, text) to service_role;

-- Fecha y hora legibles en la zona del consultorio
create function mx_when(t timestamptz) returns text language sql immutable as $$
  select to_char(t at time zone 'America/Mexico_City', 'DD/MM/YYYY HH24:MI');
$$;

-- ============ Disparadores ============
create function notify_from_patient() returns trigger
language plpgsql security definer set search_path = public as $$
declare p patients; v_pid uuid; base text;
begin
  -- jsonb: no todas las tablas tienen las mismas columnas (ai_messages no siempre trae patient_id)
  v_pid := case when tg_table_name = 'ai_messages' then (select id from patients where user_id = (to_jsonb(new) ->> 'user_id')::uuid)
                else (to_jsonb(new) ->> 'patient_id')::uuid end;
  if v_pid is null then return new; end if;
  select * into p from patients where id = v_pid;
  if p.id is null then return new; end if;
  base := '/consultorio/pacientes/' || p.id;

  if tg_table_name = 'messages' then
    if new.sender_id = p.user_id then
      perform notify_staff(p.clinic_id, p.id, 'mensaje', 'normal', 'Mensaje de ' || p.full_name, left(new.body, 160), '/consultorio/mensajes/' || p.id);
    end if;
  elsif tg_table_name = 'appointments' then
    if tg_op = 'INSERT' and new.status = 'solicitada' and auth.uid() = p.user_id then
      perform notify_staff(p.clinic_id, p.id, 'cita', 'alta', p.full_name || ' solicitó una cita', 'Para el ' || mx_when(new.starts_at) || coalesce(' · ' || new.reason, ''), '/consultorio/agenda');
    elsif tg_op = 'UPDATE' and new.status = 'cancelada' and old.status <> 'cancelada' and auth.uid() = p.user_id then
      perform notify_staff(p.clinic_id, p.id, 'cita_cancelada', 'alta', p.full_name || ' canceló su cita', 'Era el ' || mx_when(new.starts_at), '/consultorio/agenda');
    end if;
  elsif tg_table_name = 'meal_photos' then
    perform notify_staff(p.clinic_id, p.id, 'foto', 'normal', p.full_name || ' subió una foto de su comida', coalesce(new.meal, 'Comida'), base || '/comidas');
  elsif tg_table_name = 'attachments' then
    if new.uploaded_by = p.user_id then
      perform notify_staff(p.clinic_id, p.id, 'archivo', 'normal', p.full_name || ' subió un archivo', new.name, base || '/anexos');
    end if;
  elsif tg_table_name = 'recalls_24h' then
    if new.captured_by = 'paciente' then
      perform notify_staff(p.clinic_id, p.id, 'r24h', 'normal', p.full_name || ' llenó su recordatorio de 24 h', null, base || '/r24h');
    end if;
  elsif tg_table_name = 'patient_tasks' then
    if old.done_at is null and new.done_at is not null then
      perform notify_staff(p.clinic_id, p.id, 'tarea', 'normal', p.full_name || ' completó una tarea', new.title, base || '/indicaciones');
    end if;
  elsif tg_table_name = 'arco_requests' then
    perform notify_staff(p.clinic_id, p.id, 'arco', 'alta', 'Solicitud ARCO de ' || p.full_name,
      'Tipo: ' || new.kind || ' · responder antes del ' || to_char(new.due_at at time zone 'America/Mexico_City', 'DD/MM/YYYY'), '/consultorio/privacidad');
  elsif tg_table_name = 'ai_messages' then
    if new.role = 'user' and new.blocked_reason = 'emergency' then
      perform notify_staff(p.clinic_id, p.id, 'alarma', 'urgente', p.full_name || ' podría necesitar atención urgente',
        'Escribió a Vita algo que podría ser una urgencia (síntoma de alarma o ideas de hacerse daño).', '/consultorio/mensajes/' || p.id);
    elsif new.role = 'user' and new.blocked_reason = 'eating_disorder' then
      perform notify_staff(p.clinic_id, p.id, 'alarma', 'alta', p.full_name || ' mencionó conductas de riesgo alimentario',
        'Lo escribió al asistente Vita. Revisa su seguimiento.', '/consultorio/mensajes/' || p.id);
    end if;
  elsif tg_table_name = 'patients' then
    if old.privacy_accepted_at is null and new.privacy_accepted_at is not null then
      perform notify_staff(p.clinic_id, p.id, 'activacion', 'normal', p.full_name || ' activó su portal', 'Ya puede ver su plan y escribirte.', base);
    end if;
  end if;
  return new;
exception when others then
  -- Un aviso nunca debe impedir lo que hace el paciente
  return new;
end $$;
revoke all on function notify_from_patient() from public, anon, authenticated;

create trigger notify_messages after insert on messages for each row execute function notify_from_patient();
create trigger notify_appointments after insert or update of status on appointments for each row execute function notify_from_patient();
create trigger notify_meal_photos after insert on meal_photos for each row execute function notify_from_patient();
create trigger notify_attachments after insert on attachments for each row execute function notify_from_patient();
create trigger notify_recalls after insert on recalls_24h for each row execute function notify_from_patient();
create trigger notify_tasks after update of done_at on patient_tasks for each row execute function notify_from_patient();
create trigger notify_arco after insert on arco_requests for each row execute function notify_from_patient();
create trigger notify_ai_alarm after insert on ai_messages for each row when (new.blocked_reason is not null) execute function notify_from_patient();
create trigger notify_activation after update of privacy_accepted_at on patients for each row execute function notify_from_patient();
