-- TTS audio cache. Payload = { mime, audio (base64 mp3), times }; ~50-150 KB per sentence, so consider pruning old rows.
create table if not exists wt_tts_cache (
  key text primary key,
  payload jsonb not null,
  created_at timestamptz default now()
);
alter table wt_tts_cache enable row level security; -- service role only
