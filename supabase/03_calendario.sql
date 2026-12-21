-- Enlace privado para ver tus tareas con fecha en el calendario de Outlook.
-- Ejecuta esto una vez en Supabase → SQL Editor → New query → Run.

-- Un enlace secreto por usuario (la app lo crea sola la primera vez).
create table if not exists public.calendar_feeds (
  user_id     uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  token       text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  created_at  timestamptz not null default now()
);

alter table public.calendar_feeds enable row level security;
create policy "Ver mi enlace"   on public.calendar_feeds for select using (auth.uid() = user_id);
create policy "Crear mi enlace" on public.calendar_feeds for insert with check (auth.uid() = user_id);
grant select, insert on public.calendar_feeds to authenticated;

-- Devuelve las tareas pendientes con fecha de quien tenga el enlace secreto.
create or replace function public.calendar_tasks(feed_token text)
returns table (id uuid, title text, due_date date)
language sql stable security definer set search_path = public
as $$
  select t.id, t.title, t.due_date
  from tasks t
  join calendar_feeds f on f.user_id = t.user_id
  where f.token = feed_token and not t.done and t.due_date is not null
  order by t.due_date
$$;

revoke all on function public.calendar_tasks(text) from public;
grant execute on function public.calendar_tasks(text) to anon, authenticated;
