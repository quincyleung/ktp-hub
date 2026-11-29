-- Profiles: a phone number and Instagram (shown to members, like email), and
-- classes. "Taking this quarter" is saved with the quarter it was entered in,
-- so when a new quarter starts those classes count as taken without anyone
-- re-entering them.
alter table public.members
  add column if not exists phone text,
  add column if not exists instagram text,
  add column if not exists classes_now text[] not null default '{}',
  add column if not exists classes_now_quarter text,
  add column if not exists classes_taken text[] not null default '{}';
