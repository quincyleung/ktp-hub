-- KTP Hub: brothers who are inactive for a quarter, each committee's leads,
-- and announcements sent to a group instead of the whole chapter.
-- Paste into Supabase → SQL Editor → New query, and click Run. Safe to run again.

-- ---------------------------------------------------------------------------
-- Inactive for a quarter (the board marks them): off the leaderboard, and the
-- 100-point requirement doesn't apply. They can still use the app.
create table if not exists public.inactive_members (
  member_id uuid not null references public.members (id) on delete cascade,
  quarter text not null check (quarter ~ '^\d{4}-(winter|spring|summer|autumn)$'),
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (member_id, quarter)
);
alter table public.inactive_members enable row level security;

-- ---------------------------------------------------------------------------
-- Who leads each committee (the board picks them). Leads can send
-- announcements to their committee and add its meetings to the calendar.
create table if not exists public.committee_leads (
  committee_id uuid not null references public.committees (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (committee_id, member_id)
);
create index if not exists committee_leads_by_member on public.committee_leads (member_id);
alter table public.committee_leads enable row level security;

-- Committee members' emails, so announcements to a committee reach their phones.
alter table public.committee_members add column if not exists email text;

-- ---------------------------------------------------------------------------
-- Who an announcement is for: the whole chapter, the board, committee leads,
-- or one committee. Only that group sees it and gets the notification; the
-- board sees everything. ('demo' is left over from the old demo chapter.)
alter table public.posts drop constraint if exists posts_audience_check;
alter table public.posts
  add constraint posts_audience_check check (audience in ('chapter', 'demo', 'board', 'leads', 'committee'));
alter table public.posts
  add column if not exists committee_id uuid references public.committees (id) on delete set null;
create index if not exists posts_by_committee on public.posts (committee_id) where committee_id is not null;
