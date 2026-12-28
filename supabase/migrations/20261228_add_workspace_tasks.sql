create table if not exists public.workspace_tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(pg_catalog.btrim(title)) between 1 and 120),
  details text not null default '' check (char_length(details) <= 10000),
  action_items text not null default '' check (char_length(action_items) <= 10000),
  issued_at date not null default current_date,
  deadline_date date not null,
  priority text not null default 'medium',
  progress integer not null default 0 check (progress between 0 and 100),
  completed boolean not null default false,
  recipient_email text not null,
  reminder_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.workspace_tasks add column if not exists priority text not null default 'medium';
alter table public.workspace_tasks drop constraint if exists workspace_tasks_priority_check;
alter table public.workspace_tasks add constraint workspace_tasks_priority_check
  check (priority in ('low', 'medium', 'high', 'urgent'));

create index if not exists workspace_tasks_owner_deadline_idx
  on public.workspace_tasks (user_id, deadline_date);

drop trigger if exists set_workspace_tasks_updated_at on public.workspace_tasks;
create trigger set_workspace_tasks_updated_at
before update on public.workspace_tasks
for each row execute function public.set_updated_at();

alter table public.workspace_tasks enable row level security;
revoke all on table public.workspace_tasks from anon, authenticated;
grant select, insert, update, delete on table public.workspace_tasks to authenticated;

drop policy if exists workspace_tasks_select_own on public.workspace_tasks;
create policy workspace_tasks_select_own on public.workspace_tasks
for select to authenticated using (
  (select auth.uid()) = user_id and exists (
    select 1 from public.workspaces
    where workspaces.id = workspace_tasks.workspace_id and workspaces.user_id = (select auth.uid())
  )
);

drop policy if exists workspace_tasks_insert_own on public.workspace_tasks;
create policy workspace_tasks_insert_own on public.workspace_tasks
for insert to authenticated with check (
  (select auth.uid()) = user_id and exists (
    select 1 from public.workspaces
    where workspaces.id = workspace_tasks.workspace_id and workspaces.user_id = (select auth.uid())
  )
);

drop policy if exists workspace_tasks_update_own on public.workspace_tasks;
create policy workspace_tasks_update_own on public.workspace_tasks
for update to authenticated using ((select auth.uid()) = user_id)
with check (
  (select auth.uid()) = user_id and exists (
    select 1 from public.workspaces
    where workspaces.id = workspace_tasks.workspace_id and workspaces.user_id = (select auth.uid())
  )
);

drop policy if exists workspace_tasks_delete_own on public.workspace_tasks;
create policy workspace_tasks_delete_own on public.workspace_tasks
for delete to authenticated using ((select auth.uid()) = user_id);
