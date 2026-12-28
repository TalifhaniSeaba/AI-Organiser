alter table public.workspace_tasks
  add column if not exists priority text not null default 'medium';

alter table public.workspace_tasks
  drop constraint if exists workspace_tasks_priority_check;

alter table public.workspace_tasks
  add constraint workspace_tasks_priority_check
  check (priority in ('low', 'medium', 'high', 'urgent'));
