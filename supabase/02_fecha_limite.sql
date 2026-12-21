-- Agrega la fecha límite a las tareas (vacía = "sin fecha").
-- Ejecuta esto una vez en Supabase → SQL Editor → New query → Run.
alter table public.tasks add column if not exists due_date date;
