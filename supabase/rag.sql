-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Enables pgvector semantic search (RAG) and duplicate detection on public.questions.

create extension if not exists vector;

alter table public.questions add column if not exists embedding vector(768);

create index if not exists questions_embedding_idx
  on public.questions using hnsw (embedding vector_cosine_ops);

-- Uses security invoker (default) so existing RLS on public.questions applies automatically.
create or replace function public.match_questions(
  query_embedding vector(768),
  match_threshold float default 0.3,
  match_count int default 20
)
returns table (
  slug text,
  title text,
  difficulty text,
  source text,
  published boolean,
  belt text,
  belt_count integer,
  similarity float
)
language sql stable as $$
  select
    q.slug,
    q.title,
    q.difficulty,
    q.source,
    q.published,
    q.belt,
    q.belt_count,
    1 - (q.embedding <=> query_embedding) as similarity
  from public.questions q
  where q.embedding is not null
    and 1 - (q.embedding <=> query_embedding) > match_threshold
  order by q.embedding <=> query_embedding
  limit match_count;
$$;

revoke execute on function public.match_questions(vector(768), float, int) from public, anon;
grant execute on function public.match_questions(vector(768), float, int) to authenticated;
