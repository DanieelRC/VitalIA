-- Recordatorios push cada 15 minutos (comidas, agua, peso, citas).
-- Vercel Hobby solo permite crons diarios, así que el disparador vive en Supabase: pg_cron llama a
-- /api/cron/push con pg_net. La URL del sitio y el secreto se guardan en Vault (nunca en el código):
--
--   select vault.create_secret('https://tu-dominio.com', 'vitalia_site_url');
--   select vault.create_secret('<CRON_SECRET>', 'vitalia_cron_secret');
--
-- Sin esos dos secretos la tarea no hace nada (entornos locales y de prueba).

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create or replace function public.trigger_push_cron() returns void
language plpgsql security definer set search_path = '' as $$
declare
  site text;
  secret text;
begin
  select decrypted_secret into site from vault.decrypted_secrets where name = 'vitalia_site_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'vitalia_cron_secret';
  if site is null or secret is null then return; end if;
  perform net.http_get(
    url := rtrim(site, '/') || '/api/cron/push',
    headers := jsonb_build_object('Authorization', 'Bearer ' || secret),
    timeout_milliseconds := 30000
  );
end $$;

-- Solo el propio cron la ejecuta
revoke all on function public.trigger_push_cron() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'vitalia-push';
select cron.schedule('vitalia-push', '*/15 * * * *', 'select public.trigger_push_cron()');
