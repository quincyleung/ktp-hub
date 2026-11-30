-- A short reason when someone can't go ("Out of town for a hackathon"), so the
-- board has them all in one place instead of in different messages. Only the
-- board and committee leads see it. Cleared when they change to Going.
alter table public.rsvps
  add column if not exists reason text check (reason is null or char_length(reason) <= 200);
