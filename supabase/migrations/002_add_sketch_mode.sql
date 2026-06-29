-- Run in Supabase SQL Editor if you already created tables with the old schema

alter table public.projects drop constraint if exists projects_mode_check;

alter table public.projects
  add constraint projects_mode_check
  check (mode in ('photo', 'sketch', 'dimensions'));
