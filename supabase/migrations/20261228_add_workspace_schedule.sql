create table if not exists public.workspace_schedule_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(pg_catalog.btrim(title)) between 1 and 120),
  details text not null default '' check (char_length(details) <= 4000),
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null check (end_time > start_time),
  location text not null default '' check (char_length(location) <= 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists workspace_schedule_items_workspace_weekday_time_idx
  on public.workspace_schedule_items (workspace_id, weekday, start_time);
drop trigger if exists set_workspace_schedule_items_updated_at on public.workspace_schedule_items;
create trigger set_workspace_schedule_items_updated_at before update on public.workspace_schedule_items
for each row execute function public.set_updated_at();

alter table public.workspace_schedule_items enable row level security;
revoke all on table public.workspace_schedule_items from anon, authenticated;
grant select, insert, update, delete on table public.workspace_schedule_items to authenticated;

drop policy if exists workspace_schedule_items_select_own on public.workspace_schedule_items;
create policy workspace_schedule_items_select_own on public.workspace_schedule_items for select to authenticated using (
  (select auth.uid()) = user_id and exists (
    select 1 from public.workspaces where workspaces.id = workspace_schedule_items.workspace_id
      and workspaces.user_id = (select auth.uid())
  )
);
drop policy if exists workspace_schedule_items_insert_own on public.workspace_schedule_items;
create policy workspace_schedule_items_insert_own on public.workspace_schedule_items for insert to authenticated with check (
  (select auth.uid()) = user_id and exists (
    select 1 from public.workspaces where workspaces.id = workspace_schedule_items.workspace_id
      and workspaces.user_id = (select auth.uid())
  )
);
drop policy if exists workspace_schedule_items_update_own on public.workspace_schedule_items;
create policy workspace_schedule_items_update_own on public.workspace_schedule_items for update to authenticated
using ((select auth.uid()) = user_id) with check (
  (select auth.uid()) = user_id and exists (
    select 1 from public.workspaces where workspaces.id = workspace_schedule_items.workspace_id
      and workspaces.user_id = (select auth.uid())
  )
);
drop policy if exists workspace_schedule_items_delete_own on public.workspace_schedule_items;
create policy workspace_schedule_items_delete_own on public.workspace_schedule_items for delete to authenticated
using ((select auth.uid()) = user_id);
