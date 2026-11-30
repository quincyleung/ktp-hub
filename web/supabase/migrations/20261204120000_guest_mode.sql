-- Guest mode: anyone who signs in and isn't on the roster gets the whole app on
-- made-up brothers, events and announcements. Two things of their own are
-- saved: their profile, and the points they add on Brothers' points. Only the
-- app's server reads these (row-level security on, no policies), and only for
-- that guest.

-- A guest's profile, set up at sign-in like a brother's. Only they see it.
create table if not exists public.guest_profiles (
  user_id text primary key check (char_length(user_id) between 1 and 100),
  name text check (name is null or char_length(btrim(name)) between 1 and 80),
  pronouns text,
  year text,
  major text,
  minor text,
  hometown text,
  pledge_class text,
  linkedin text,
  phone text,
  instagram text,
  interests text[] not null default '{}' check (cardinality(interests) <= 10),
  about text,
  image_url text,
  updated_at timestamptz not null default now()
);
alter table public.guest_profiles enable row level security;

-- Points a guest adds to the made-up brothers (sample-1, sample-2, ...).
create table if not exists public.guest_points (
  id uuid primary key default gen_random_uuid(),
  user_id text not null check (char_length(user_id) between 1 and 100),
  brother text not null check (brother ~ '^sample-[0-9]+$'),
  category text not null check (category in ('chapter', 'dues', 'committee', 'service', 'membership', 'social')),
  points integer not null check (points between -30 and 30 and points <> 0),
  note text not null check (char_length(btrim(note)) between 1 and 120),
  created_at timestamptz not null default now()
);
create index if not exists guest_points_user_id on public.guest_points (user_id);
alter table public.guest_points enable row level security;

-- Made-up announcements for guests, from made-up board members, in place of
-- the chapter's real ones. demo_owner 'sample' marks them as every guest's
-- (a guest's own posts have their user id). Members never see 'demo' posts.
insert into public.posts (id, audience, demo_owner, kind, title, body, notify, created_by, created_at)
values
  ('5a3b0c1e-0001-4000-8000-000000000001', 'demo', 'sample', 'announcement', 'Winter Formal tickets are live',
   'Tickets are $25 and close next Friday. Dinner and a DJ. Pay the social chair to get on the list.', false, 'Avery Chen', now() - interval '3 hours'),
  ('5a3b0c1e-0002-4000-8000-000000000002', 'demo', 'sample', 'announcement', 'Pick our spring philanthropy',
   'Vote by Sunday. The winner is our service event in the spring.', false, 'Jordan Patel', now() - interval '1 day'),
  ('5a3b0c1e-0003-4000-8000-000000000003', 'demo', 'sample', 'announcement', 'Resume reviews with alumni',
   'Bring a printed copy of your resume to the Resume Workshop. Alumni will give feedback one-on-one.', false, 'Avery Chen', now() - interval '2 days'),
  ('5a3b0c1e-0004-4000-8000-000000000004', 'demo', 'sample', 'announcement', 'Welcome, new pledge class!',
   'Say hi at Chapter Meeting on Sunday, and find them on People.', false, 'Jordan Patel', now() - interval '6 days')
on conflict (id) do nothing;

insert into public.poll_options (id, post_id, label, position)
values
  ('5a3b0c1e-0102-4000-8000-000000000001', '5a3b0c1e-0002-4000-8000-000000000002', 'Food bank volunteering', 0),
  ('5a3b0c1e-0102-4000-8000-000000000002', '5a3b0c1e-0002-4000-8000-000000000002', 'Coding workshop for high schoolers', 1),
  ('5a3b0c1e-0102-4000-8000-000000000003', '5a3b0c1e-0002-4000-8000-000000000002', 'Charity 5K', 2)
on conflict (id) do nothing;
