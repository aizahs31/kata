-- Run once: SQL Editor -> New query -> paste -> Run.

-- "Previously viewed": one row per user and question, with the last time they opened it.
create table if not exists public.question_views (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  question_id uuid not null references public.questions on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (user_id, question_id)
);

create index if not exists question_views_recent on public.question_views (user_id, viewed_at desc);

alter table public.question_views enable row level security;

-- Each user only sees and writes their own history.
drop policy if exists "own views" on public.question_views;
create policy "own views" on public.question_views
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
