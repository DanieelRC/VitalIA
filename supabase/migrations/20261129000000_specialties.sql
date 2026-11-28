-- Especialidades: el sistema muestra las medidas, fórmulas y secciones de cada especialidad.
-- null = sin elegir (todo visible, como hasta ahora) para no cambiar nada a los consultorios actuales.
alter table clinic_settings add column if not exists specialties text[];
-- Perfil de evaluación de un paciente concreto (p. ej. un deportista en un consultorio general)
alter table patients add column if not exists eval_profile text check (eval_profile in ('general', 'deportiva', 'clinica', 'pediatria_materno'));
-- Longitudes (talla sentado, envergadura, altura de rodilla…) y tomas repetidas ISAK con su error técnico
alter table anthropometry add column if not exists lengths jsonb not null default '{}';
alter table anthropometry add column if not exists takes jsonb;
comment on column anthropometry.lengths is 'cm: talla_sentado, envergadura, altura_rodilla, hemienvergadura, rodilla_maleolo';
comment on column anthropometry.takes is 'Tomas repetidas por medida ({"s.triceps":[12.1,12.4]}); el valor guardado es la media (2) o la mediana (3)';
