
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
begin
  create type public.organiser_mode as enum ('school', 'work');
exception
  when duplicate_object then null;
end
$$;

create table if not exists public.mode_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  mode public.organiser_mode not null,
  progress jsonb not null default '{}'::jsonb
    check (jsonb_typeof(progress) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, mode)
);

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mode public.organiser_mode not null,
  name text not null check (char_length(pg_catalog.btrim(name)) between 1 and 80),
  progress jsonb not null default '{}'::jsonb
    check (jsonb_typeof(progress) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists workspaces_user_mode_created_idx
  on public.workspaces (user_id, mode, created_at);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(nullif(pg_catalog.btrim(new.raw_user_meta_data ->> 'full_name'), ''), 'New user')
  )
  on conflict (id) do nothing;

  insert into public.workspaces (user_id, mode, name)
  values (new.id, 'school', 'My School'), (new.id, 'work', 'My Work');

  return new;
end;
$$;

create or replace function public.prevent_deleting_last_workspace()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  workspace_count integer;
begin
  perform 1 from auth.users where id = old.user_id for update;
  if not found then
    -- Let the user's ON DELETE CASCADE remove all of their workspaces.
    return old;
  end if;
  select pg_catalog.count(*) into workspace_count
  from public.workspaces
  where user_id = old.user_id and mode = old.mode;

  if workspace_count <= 1 then
    raise exception using
      errcode = '23514',
      message = 'At least one workspace must remain in each mode';
  end if;

  return old;
end;
$$;

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists set_mode_progress_updated_at on public.mode_progress;
create trigger set_mode_progress_updated_at
before update on public.mode_progress
for each row execute function public.set_updated_at();

drop trigger if exists set_workspaces_updated_at on public.workspaces;
create trigger set_workspaces_updated_at
before update on public.workspaces
for each row execute function public.set_updated_at();

drop trigger if exists keep_one_workspace_per_mode on public.workspaces;
create trigger keep_one_workspace_per_mode
before delete on public.workspaces
for each row execute function public.prevent_deleting_last_workspace();

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

insert into public.workspaces (user_id, mode, name)
select users.id, modes.mode, modes.default_name
from auth.users as users
cross join (values
  ('school'::public.organiser_mode, 'My School'),
  ('work'::public.organiser_mode, 'My Work')
) as modes(mode, default_name)
where not exists (
  select 1 from public.workspaces
  where user_id = users.id and mode = modes.mode
);

alter table public.profiles enable row level security;
alter table public.mode_progress enable row level security;
alter table public.workspaces enable row level security;

revoke all on table public.profiles from anon, authenticated;
revoke all on table public.mode_progress from anon, authenticated;
revoke all on table public.workspaces from anon, authenticated;
grant select on table public.profiles to authenticated;
grant update (full_name) on table public.profiles to authenticated;
grant select, insert, update, delete on table public.mode_progress to authenticated;
grant select, insert, update, delete on table public.workspaces to authenticated;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own
on public.profiles
for select
to authenticated
using ((select auth.uid()) = id);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own
on public.profiles
for update
to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

drop policy if exists mode_progress_select_own on public.mode_progress;
create policy mode_progress_select_own
on public.mode_progress
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists mode_progress_insert_own on public.mode_progress;
create policy mode_progress_insert_own
on public.mode_progress
for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists mode_progress_update_own on public.mode_progress;
create policy mode_progress_update_own
on public.mode_progress
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists mode_progress_delete_own on public.mode_progress;
create policy mode_progress_delete_own
on public.mode_progress
for delete
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists workspaces_select_own on public.workspaces;
create policy workspaces_select_own
on public.workspaces
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists workspaces_insert_own on public.workspaces;
create policy workspaces_insert_own
on public.workspaces
for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists workspaces_update_own on public.workspaces;
create policy workspaces_update_own
on public.workspaces
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists workspaces_delete_own on public.workspaces;
create policy workspaces_delete_own
on public.workspaces
for delete
to authenticated
using ((select auth.uid()) = user_id);

create table if not exists public.workspace_notes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(pg_catalog.btrim(title)) between 1 and 120),
  content text not null check (char_length(content) between 1 and 100000),
  source_type text not null default 'typed'
    check (source_type in ('typed', 'pdf', 'image', 'voice', 'summary')),
  source_file_name text check (source_file_name is null or char_length(source_file_name) <= 255),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists workspace_notes_owner_workspace_updated_idx
  on public.workspace_notes (user_id, workspace_id, updated_at desc);

drop trigger if exists set_workspace_notes_updated_at on public.workspace_notes;
create trigger set_workspace_notes_updated_at
before update on public.workspace_notes
for each row execute function public.set_updated_at();

alter table public.workspace_notes enable row level security;
revoke all on table public.workspace_notes from anon, authenticated;
grant select, insert, update, delete on table public.workspace_notes to authenticated;

drop policy if exists workspace_notes_select_own on public.workspace_notes;
create policy workspace_notes_select_own
on public.workspace_notes
for select
to authenticated
using (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.workspaces
    where workspaces.id = workspace_notes.workspace_id
      and workspaces.user_id = (select auth.uid())
  )
);

drop policy if exists workspace_notes_insert_own on public.workspace_notes;
create policy workspace_notes_insert_own
on public.workspace_notes
for insert
to authenticated
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.workspaces
    where workspaces.id = workspace_notes.workspace_id
      and workspaces.user_id = (select auth.uid())
  )
);

drop policy if exists workspace_notes_update_own on public.workspace_notes;
create policy workspace_notes_update_own
on public.workspace_notes
for update
to authenticated
using ((select auth.uid()) = user_id)
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.workspaces
    where workspaces.id = workspace_notes.workspace_id
      and workspaces.user_id = (select auth.uid())
  )
);

drop policy if exists workspace_notes_delete_own on public.workspace_notes;
create policy workspace_notes_delete_own
on public.workspace_notes
for delete
to authenticated
using ((select auth.uid()) = user_id);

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

create index if not exists workspace_tasks_owner_deadline_idx on public.workspace_tasks (user_id, deadline_date);
drop trigger if exists set_workspace_tasks_updated_at on public.workspace_tasks;
create trigger set_workspace_tasks_updated_at before update on public.workspace_tasks
for each row execute function public.set_updated_at();
alter table public.workspace_tasks enable row level security;
revoke all on table public.workspace_tasks from anon, authenticated;
grant select, insert, update, delete on table public.workspace_tasks to authenticated;
drop policy if exists workspace_tasks_select_own on public.workspace_tasks;
create policy workspace_tasks_select_own on public.workspace_tasks for select to authenticated using (
  (select auth.uid()) = user_id and exists (
    select 1 from public.workspaces where workspaces.id = workspace_tasks.workspace_id
      and workspaces.user_id = (select auth.uid())
  )
);
drop policy if exists workspace_tasks_insert_own on public.workspace_tasks;
create policy workspace_tasks_insert_own on public.workspace_tasks for insert to authenticated with check (
  (select auth.uid()) = user_id and exists (
    select 1 from public.workspaces where workspaces.id = workspace_tasks.workspace_id
      and workspaces.user_id = (select auth.uid())
  )
);
drop policy if exists workspace_tasks_update_own on public.workspace_tasks;
create policy workspace_tasks_update_own on public.workspace_tasks for update to authenticated
using ((select auth.uid()) = user_id) with check (
  (select auth.uid()) = user_id and exists (
    select 1 from public.workspaces where workspaces.id = workspace_tasks.workspace_id
      and workspaces.user_id = (select auth.uid())
  )
);
drop policy if exists workspace_tasks_delete_own on public.workspace_tasks;
create policy workspace_tasks_delete_own on public.workspace_tasks for delete to authenticated
using ((select auth.uid()) = user_id);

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
