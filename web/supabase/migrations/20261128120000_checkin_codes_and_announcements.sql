-- KTP Hub: one fixed code per check-in, and polls, photos, files and links on announcements.
-- Paste into Supabase → SQL Editor → New query, and click Run. Safe to run again.

-- ---------------------------------------------------------------------------
-- Check-in codes: each check-in gets one 6-letter code (shown as a QR code and
-- as letters) instead of a code that changes every 30 seconds. Consonants
-- only, so a code never spells a word and never matches the guests' SAMPLE.
create or replace function public.new_checkin_code() returns text
language sql volatile as $$
  select string_agg(substr('BCDFGHJKLMNPQRSTVWXZ', 1 + floor(random() * 20)::int, 1), '')
  from generate_series(1, 6)
$$;

alter table public.checkins add column if not exists code text;
update public.checkins set code = public.new_checkin_code() where code is null;
alter table public.checkins alter column code set default public.new_checkin_code();
alter table public.checkins alter column code set not null;
create unique index if not exists checkins_code on public.checkins (code);

-- The rotating code's secret isn't used anymore.
alter table public.checkins alter column secret drop not null;

-- ---------------------------------------------------------------------------
-- Announcements: links, photos and files, and polls.

-- Links with a label, like [{"label": "RSVP on Partiful", "url": "https://partiful.com/..."}].
alter table public.posts add column if not exists links jsonb not null default '[]'::jsonb;

-- Photos and files on a post. The files themselves are in Storage, in the
-- private "post-files" bucket; the app hands out links that expire.
create table if not exists public.post_attachments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  kind text not null check (kind in ('photo', 'file')),
  path text not null unique check (char_length(path) <= 300),
  name text not null check (char_length(name) between 1 and 200),
  size integer not null check (size between 1 and 10485760),
  mime text not null check (char_length(mime) <= 120),
  position smallint not null default 0,
  created_at timestamptz not null default now()
);
alter table public.post_attachments enable row level security;
create index if not exists post_attachments_by_post on public.post_attachments (post_id, position);

-- A poll on a post: its choices, and one vote per person (they can change it).
-- Guests' votes (is_member = false) only count in what that guest sees, so
-- graders can try polls without changing the chapter's results.
create table if not exists public.poll_options (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 80),
  position smallint not null
);
alter table public.poll_options enable row level security;
create index if not exists poll_options_by_post on public.poll_options (post_id, position);

create table if not exists public.poll_votes (
  post_id uuid not null references public.posts (id) on delete cascade,
  option_id uuid not null references public.poll_options (id) on delete cascade,
  user_id text not null,
  is_member boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.poll_votes enable row level security;

-- The private bucket for photos and files: 10 MB each, common photo and
-- document types only. Supabase's free plan includes 1 GB of storage.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'post-files',
  'post-files',
  false,
  10485760,
  array[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'application/pdf', 'text/plain', 'text/csv',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
