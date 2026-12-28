alter table public.workspace_notes
  drop constraint if exists workspace_notes_source_type_check;

alter table public.workspace_notes
  add constraint workspace_notes_source_type_check
  check (source_type in ('typed', 'pdf', 'image', 'voice', 'summary'));
