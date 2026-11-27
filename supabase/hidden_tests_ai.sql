-- Run once after schema.sql: SQL Editor -> New query -> paste -> Run.

-- Hidden tests: only the creator can read them directly. Solvers only get inputs
-- through hidden_inputs() and pass/fail through check_hidden(); expected outputs never leave the DB.
create table public.hidden_tests (
  question_id uuid primary key references public.questions on delete cascade,
  tests jsonb not null default '[]'
);

alter table public.hidden_tests enable row level security;

create policy "creator only" on public.hidden_tests
  for all to authenticated
  using (exists (select 1 from public.questions q where q.id = question_id and q.created_by = auth.uid()))
  with check (exists (select 1 from public.questions q where q.id = question_id and q.created_by = auth.uid()));

-- Same rule as lib/judge.ts: ignore trailing spaces per line and trailing blank lines.
create function public.kata_norm(s text) returns text
language sql immutable as $$
  select regexp_replace(regexp_replace(replace(coalesce(s, ''), E'\r\n', E'\n'), '[ \t]+$', '', 'gn'), '\s+$', '')
$$;

create function public.hidden_inputs(q_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x.t -> 'input' order by x.n), '[]'::jsonb)
  from questions q
  join hidden_tests h on h.question_id = q.id
  cross join lateral jsonb_array_elements(h.tests) with ordinality as x(t, n)
  where q.slug = q_slug and (q.published or q.created_by = auth.uid())
$$;

create function public.check_hidden(q_slug text, outputs jsonb) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(kata_norm(outputs ->> (x.n - 1)::int) = kata_norm(x.t ->> 'expected') order by x.n), '[]'::jsonb)
  from questions q
  join hidden_tests h on h.question_id = q.id
  cross join lateral jsonb_array_elements(h.tests) with ordinality as x(t, n)
  where q.slug = q_slug and (q.published or q.created_by = auth.uid())
$$;

revoke execute on function public.hidden_inputs(text), public.check_hidden(text, jsonb) from public, anon;
grant execute on function public.hidden_inputs(text), public.check_hidden(text, jsonb) to authenticated;

-- AI calls per user, for daily limits.
create table public.ai_usage (
  id bigserial primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('fill', 'check')),
  created_at timestamptz not null default now()
);

alter table public.ai_usage enable row level security;

create policy "own usage read" on public.ai_usage for select to authenticated using (user_id = auth.uid());
create policy "own usage write" on public.ai_usage for insert to authenticated with check (user_id = auth.uid());
