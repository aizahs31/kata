-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null check (length(title) between 1 and 200),
  description_html text not null default '',
  source text not null default 'custom' check (source in ('leetcode', 'gfg', 'custom')),
  source_url text unique,
  difficulty text,
  -- { "python": { "prefix": "", "starter": "", "suffix": "" }, "cpp": {...}, "java": {...} }
  block_code jsonb not null default '{}',
  -- [ { "input": "", "expected": "" }, ... ]
  tests jsonb not null default '[]',
  published boolean not null default false,
  -- Dojo belt whose tests asked this question (e.g. 'Blue'), and how many times it was asked there.
  belt text,
  belt_count integer not null default 0 check (belt_count >= 0),
  created_by uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.questions enable row level security;

create policy "read published or own" on public.questions
  for select to authenticated using (published or created_by = auth.uid());

create policy "create as self" on public.questions
  for insert to authenticated with check (created_by = auth.uid());

create policy "creator edits" on public.questions
  for update to authenticated using (created_by = auth.uid()) with check (created_by = auth.uid());

create policy "creator deletes" on public.questions
  for delete to authenticated using (created_by = auth.uid());
