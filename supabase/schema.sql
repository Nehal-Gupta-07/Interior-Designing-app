-- Run this in the Supabase SQL Editor (Dashboard → SQL → New query)

-- Projects: one design job (room + brief)
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  mode text not null check (mode in ('photo', 'sketch', 'dimensions')),
  instructions text not null,
  dimensions jsonb,
  text_history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Iterations: each generated / refined image
create table if not exists public.iterations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  version int not null,
  label text not null,
  design_notes text not null default '',
  storage_path text not null,
  mime_type text not null default 'image/png',
  created_at timestamptz not null default now(),
  unique (project_id, version)
);

create index if not exists idx_iterations_project_id on public.iterations(project_id);
create index if not exists idx_projects_created_at on public.projects(created_at desc);

-- Storage bucket (create in Dashboard → Storage → New bucket)
-- Name: design-images
-- Public bucket: ON (single-user app; use private + signed URLs for multi-user later)

-- Optional: disable RLS for single-user service-role-only access from your Next.js server
alter table public.projects enable row level security;
alter table public.iterations enable row level security;

-- No public policies — all access via SUPABASE_SERVICE_ROLE_KEY on the server only
