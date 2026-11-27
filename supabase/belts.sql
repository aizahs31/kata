-- Run once on an existing database (schema.sql already has these columns for new ones):
-- SQL Editor -> New query -> paste -> Run. Then run each supabase/seed/blue_belt_N.sql.

-- Dojo belt whose tests asked this question (e.g. 'Blue'), and how many times it was asked there.
alter table public.questions add column if not exists belt text;
alter table public.questions add column if not exists belt_count integer not null default 0 check (belt_count >= 0);
