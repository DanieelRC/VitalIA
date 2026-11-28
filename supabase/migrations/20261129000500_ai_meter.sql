-- Medidor de uso del asistente IA para cada usuario (nutriólogo o paciente), sin exponer dólares ni tokens.
-- Devuelve los mismos límites que aplica ai_reserve para que el medidor y el bloqueo coincidan.
create or replace function my_ai_meter() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  r user_role;
  cid uuid := clinic_of_user(auth.uid());
  s ai_settings;
  month_start timestamptz := date_trunc('month', now());
  budget numeric; spent numeric; avg_pro numeric; avg_pat numeric; calls int;
  today_msgs int := 0; month_tokens int := 0; month_msgs int := 0;
begin
  if uid is null or cid is null then return null; end if;
  select role into r from profiles where id = uid;
  select * into s from ai_settings where clinic_id = cid;
  if not found then return null; end if;
  select least(s.monthly_budget_usd, coalesce(c.ai_budget_override_usd, p.ai_budget_usd)) into budget
  from clinics c join plans p on p.code = c.plan where c.id = cid;
  select coalesce(sum(cost_usd), 0), count(*) into spent, calls from ai_usage where clinic_id = cid and created_at >= month_start;
  -- Costo promedio real por consulta en los últimos 90 días (null si hay pocos datos)
  select case when count(*) >= 10 then avg(cost_usd) end into avg_pro from ai_usage where clinic_id = cid and role = 'nutriologo' and created_at > now() - interval '90 days' and cost_usd > 0;
  select case when count(*) >= 10 then avg(cost_usd) end into avg_pat from ai_usage where clinic_id = cid and role = 'paciente' and created_at > now() - interval '90 days' and cost_usd > 0;
  if r = 'paciente' then
    select count(*) into today_msgs from ai_usage where user_id = uid and created_at >= date_trunc('day', now());
    select coalesce(sum(input_tokens + output_tokens), 0), count(*) into month_tokens, month_msgs from ai_usage where user_id = uid and created_at >= month_start;
    -- Al paciente solo se le informa lo suyo y si el consultorio aún tiene uso disponible para él
    return jsonb_build_object(
      'role', 'paciente', 'enabled', s.enabled and clinic_is_active(cid),
      'today', today_msgs, 'daily_limit', s.patient_daily_messages,
      'month_tokens', month_tokens, 'month_tokens_limit', s.patient_monthly_tokens, 'month_msgs', month_msgs,
      'clinic_available', spent < budget * (1 - s.pro_reserve_pct / 100)
    );
  end if;
  return jsonb_build_object(
    'role', 'nutriologo', 'enabled', s.enabled and clinic_is_active(cid), 'budget', budget, 'spent', spent, 'calls', calls,
    'avg_pro', avg_pro, 'avg_patient', avg_pat, 'pro_reserve_pct', s.pro_reserve_pct
  );
end $$;
revoke all on function my_ai_meter() from public, anon;
grant execute on function my_ai_meter() to authenticated;
