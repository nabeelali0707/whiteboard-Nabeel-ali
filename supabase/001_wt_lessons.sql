-- Whiteboard Teacher: per-user lesson library. Paste into the Supabase SQL Editor (safe to re-run).
-- Named wt_lessons so it never clashes with the `lessons` table in the BoardTalk schema.
create table if not exists public.wt_lessons (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  q          text not null check (char_length(q) between 1 and 200),
  title      text not null default '' check (char_length(title) <= 80),
  lang       text not null default 'en' check (char_length(lang) <= 16),
  scenes     jsonb not null check (jsonb_typeof(scenes) = 'array' and jsonb_array_length(scenes) between 1 and 80 and pg_column_size(scenes) < 500000),
  created_at timestamptz not null default now()
);
create index if not exists wt_lessons_user_created on public.wt_lessons (user_id, created_at desc);

alter table public.wt_lessons enable row level security;
drop policy if exists wt_lessons_select on public.wt_lessons;
drop policy if exists wt_lessons_insert on public.wt_lessons;
drop policy if exists wt_lessons_update on public.wt_lessons;
drop policy if exists wt_lessons_delete on public.wt_lessons;
create policy wt_lessons_select on public.wt_lessons for select to authenticated using ((select auth.uid()) = user_id);
create policy wt_lessons_insert on public.wt_lessons for insert to authenticated with check ((select auth.uid()) = user_id);
create policy wt_lessons_update on public.wt_lessons for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy wt_lessons_delete on public.wt_lessons for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.wt_lessons from anon;
grant select, insert, update, delete on public.wt_lessons to authenticated;
