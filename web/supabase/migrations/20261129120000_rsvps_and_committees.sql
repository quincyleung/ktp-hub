-- KTP Hub: RSVPs ("Going" / "Can't go") for events, and committees brothers join for the quarter.
-- Paste into Supabase → SQL Editor → New query, and click Run. Safe to run again.

-- ---------------------------------------------------------------------------
-- RSVPs: one answer per person per event. event_id is the app's id for a
-- Google Calendar event (or one occurrence of a repeating one), which stays
-- the same if the event's time changes. Guests (member_id null) only count
-- in what they see themselves, so graders can try it without changing counts.
create table if not exists public.rsvps (
  event_id text not null check (char_length(event_id) between 3 and 400),
  user_id text not null,
  member_id uuid references public.members (id) on delete cascade,
  email text not null, -- to skip the event's reminder push when they can't go
  going boolean not null,
  updated_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index if not exists rsvps_by_member on public.rsvps (member_id);
alter table public.rsvps enable row level security;

-- ---------------------------------------------------------------------------
-- Committees for a quarter (the board adds them), and who's on each.
-- A calendar event is a committee's meeting when its title has the word
-- "Committee" and the committee's name or one of its other names (like
-- "Prof Dev" for Professional Development), or is exactly one of them.
create table if not exists public.committees (
  id uuid primary key default gen_random_uuid(),
  quarter text not null check (quarter ~ '^\d{4}-(winter|spring|summer|autumn)$'),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  aliases text[] not null default '{}' check (cardinality(aliases) <= 10),
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists committees_one_name on public.committees (quarter, lower(btrim(name)));
alter table public.committees enable row level security;

create table if not exists public.committee_members (
  committee_id uuid not null references public.committees (id) on delete cascade,
  user_id text not null,
  member_id uuid references public.members (id) on delete cascade, -- null for guests
  created_at timestamptz not null default now(),
  primary key (committee_id, user_id)
);
create index if not exists committee_members_by_member on public.committee_members (member_id);
alter table public.committee_members enable row level security;
