-- Every generated lesson, keyed by normalized topic + grade + language (see server/cache.ts).
create table if not exists public.wt_lesson_cache (
  key text primary key,
  topic text not null,
  title text not null,
  grade_level text not null,
  lang text not null,
  tier text not null,
  plan jsonb,
  routing jsonb,
  scenes jsonb not null,
  study_pack jsonb,
  created_at timestamptz not null default now(),
  last_accessed_at timestamptz not null default now(),
  hits integer not null default 0
);

-- RLS on with no policies: only the server's service-role key can read or write.
alter table public.wt_lesson_cache enable row level security;
