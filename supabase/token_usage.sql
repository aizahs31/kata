-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Adds token/model tracking to ai_usage and GROUP BY summary functions.

alter table public.ai_usage add column if not exists model text;
alter table public.ai_usage add column if not exists prompt_tokens integer not null default 0;
alter table public.ai_usage add column if not exists completion_tokens integer not null default 0;

drop policy if exists "own usage update" on public.ai_usage;
create policy "own usage update" on public.ai_usage
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- GROUP BY: count published questions per dojo belt.
create or replace function public.belt_stats()
returns table (belt text, question_count bigint)
language sql stable as $$
  select q.belt, count(*) as question_count
  from public.questions q
  where q.published and q.belt is not null
  group by q.belt
  order by question_count desc;
$$;

-- GROUP BY: summarize each user's AI token usage by kind and model.
create or replace function public.my_ai_usage_summary()
returns table (
  kind text,
  model text,
  calls bigint,
  prompt_tokens bigint,
  completion_tokens bigint
)
language sql stable as $$
  select
    u.kind,
    coalesce(u.model, 'unknown') as model,
    count(*) as calls,
    coalesce(sum(u.prompt_tokens), 0) as prompt_tokens,
    coalesce(sum(u.completion_tokens), 0) as completion_tokens
  from public.ai_usage u
  where u.user_id = auth.uid()
  group by u.kind, coalesce(u.model, 'unknown')
  order by calls desc;
$$;
