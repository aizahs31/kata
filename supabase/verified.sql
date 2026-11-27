-- Run once, after the other SQL files: SQL Editor -> New query -> paste -> Run.
-- A question that is published AND verified is locked: nobody can edit or delete it from the app.

alter table public.questions add column if not exists verified boolean not null default false;

-- Only the project owner (SQL Editor) can verify. Writes from the app keep the old value.
create or replace function public.keep_verified() returns trigger
language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.verified := false;
    else
      new.verified := old.verified;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists keep_verified on public.questions;
create trigger keep_verified before insert or update on public.questions
  for each row execute function public.keep_verified();

drop policy if exists "creator edits" on public.questions;
create policy "creator edits" on public.questions
  for update to authenticated
  using (created_by = auth.uid() and not (published and verified))
  with check (created_by = auth.uid());

drop policy if exists "creator deletes" on public.questions;
create policy "creator deletes" on public.questions
  for delete to authenticated using (created_by = auth.uid() and not (published and verified));

-- Hidden tests: the creator can always read them, but only change them while the question is not locked.
drop policy if exists "creator only" on public.hidden_tests;
drop policy if exists "creator reads" on public.hidden_tests;
drop policy if exists "creator writes" on public.hidden_tests;
create policy "creator reads" on public.hidden_tests
  for select to authenticated
  using (exists (select 1 from public.questions q where q.id = question_id and q.created_by = auth.uid()));
create policy "creator writes" on public.hidden_tests
  for all to authenticated
  using (exists (select 1 from public.questions q where q.id = question_id and q.created_by = auth.uid() and not (q.published and q.verified)))
  with check (exists (select 1 from public.questions q where q.id = question_id and q.created_by = auth.uid() and not (q.published and q.verified)));

-- To verify a question later:  update public.questions set verified = true where slug = '...';
