create table if not exists public.workspace_meetings (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(pg_catalog.btrim(title)) between 1 and 160),
  attendee_name text not null default '',
  attendee_email text not null default '',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  google_meet_url text not null default '',
  agenda text not null default '' check (char_length(agenda) <= 20000),
  minutes text not null default '' check (char_length(minutes) <= 30000),
  summary text not null default '',
  action_items jsonb not null default '[]'::jsonb check (jsonb_typeof(action_items) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index if not exists workspace_meetings_workspace_start_idx on public.workspace_meetings (workspace_id, starts_at);
drop trigger if exists set_workspace_meetings_updated_at on public.workspace_meetings;
create trigger set_workspace_meetings_updated_at before update on public.workspace_meetings for each row execute function public.set_updated_at();
alter table public.workspace_meetings enable row level security;
revoke all on table public.workspace_meetings from anon, authenticated;
grant select, insert, update, delete on table public.workspace_meetings to authenticated;
drop policy if exists workspace_meetings_select_own on public.workspace_meetings;
create policy workspace_meetings_select_own on public.workspace_meetings for select to authenticated using ((select auth.uid()) = user_id and exists (select 1 from public.workspaces where workspaces.id = workspace_meetings.workspace_id and workspaces.user_id = (select auth.uid())));
drop policy if exists workspace_meetings_insert_own on public.workspace_meetings;
create policy workspace_meetings_insert_own on public.workspace_meetings for insert to authenticated with check ((select auth.uid()) = user_id and exists (select 1 from public.workspaces where workspaces.id = workspace_meetings.workspace_id and workspaces.user_id = (select auth.uid())));
drop policy if exists workspace_meetings_update_own on public.workspace_meetings;
create policy workspace_meetings_update_own on public.workspace_meetings for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id and exists (select 1 from public.workspaces where workspaces.id = workspace_meetings.workspace_id and workspaces.user_id = (select auth.uid())));
drop policy if exists workspace_meetings_delete_own on public.workspace_meetings;
create policy workspace_meetings_delete_own on public.workspace_meetings for delete to authenticated using ((select auth.uid()) = user_id);
