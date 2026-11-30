-- Which announcements each person has opened, for the blue "unread" dot and
-- the Unread filter on All announcements. One row per person per post; deleting
-- a post deletes its rows. Only the app's server reads it (RLS on, no policies).
create table if not exists public.post_reads (
  user_id text not null check (char_length(user_id) between 1 and 100),
  post_id uuid not null references public.posts (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
alter table public.post_reads enable row level security;
