-- Ejecuta esto una sola vez en Supabase → SQL Editor → New query → Run.

create table if not exists public.tasks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 500),
  done        boolean not null default false,
  done_at     timestamptz,
  due_date    date,
  created_at  timestamptz not null default now()
);

create index if not exists tasks_user_idx on public.tasks (user_id, created_at desc);

-- Seguridad: cada usuario solo ve y modifica sus propias tareas.
alter table public.tasks enable row level security;

create policy "Ver mis tareas"     on public.tasks for select using (auth.uid() = user_id);
create policy "Crear mis tareas"   on public.tasks for insert with check (auth.uid() = user_id);
create policy "Editar mis tareas"  on public.tasks for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Borrar mis tareas"  on public.tasks for delete using (auth.uid() = user_id);

-- Permiso para que los usuarios con sesión iniciada usen la tabla.
grant select, insert, update, delete on public.tasks to authenticated;

-- Sincronización en vivo entre celular y PC.
alter publication supabase_realtime add table public.tasks;
