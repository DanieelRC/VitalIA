-- Autoservicio del paciente

-- 1. Un registro de progreso por día: el paciente completa el registro del día (peso rápido + formulario)
--    en lugar de crear duplicados. Solo sus propios registros y sin cambiar de paciente.
drop policy if exists patient_update on progress_logs;
create policy patient_update on progress_logs for update to authenticated
  using (patient_id = current_patient_id())
  with check (patient_id = current_patient_id());

-- 2. Reprogramar una cita propia futura: vuelve a "solicitada" para que el nutriólogo confirme el nuevo horario.
--    El traslape con otras citas lo impide la restricción de exclusión existente (23P01).
create or replace function reschedule_my_appointment(p_id uuid, p_starts timestamptz, p_ends timestamptz) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if p_starts <= now() + interval '2 hours' or p_ends <= p_starts or p_ends - p_starts > interval '4 hours' then
    return false;
  end if;
  update appointments set starts_at = p_starts, ends_at = p_ends, status = 'solicitada'
  where id = p_id and patient_id = current_patient_id() and starts_at > now() and status in ('solicitada', 'confirmada');
  return found;
end $$;

revoke all on function reschedule_my_appointment(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function reschedule_my_appointment(uuid, timestamptz, timestamptz) to authenticated;
