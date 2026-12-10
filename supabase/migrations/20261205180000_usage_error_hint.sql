alter table public.usage_events
  add column if not exists error_hint text check (error_hint is null or char_length(error_hint) <= 120);
