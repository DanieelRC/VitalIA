-- Escala de heces de Bristol (1 a 7) en el registro diario del paciente
alter table daily_logs add column if not exists bristol int check (bristol between 1 and 7);
