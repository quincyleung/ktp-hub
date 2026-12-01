-- KTP Hub: security fixes from the Dec 1 review. Safe to run more than once.
-- The result at the end says what each part did.

-- 1. Wrong check-in codes: the app allows 5 per person in 5 minutes, so nobody
--    can try codes until one works. Each wrong code is one row (kept a day).
create table if not exists public.checkin_misses (
  user_id text not null,
  at timestamptz not null default now()
);
create index if not exists checkin_misses_user_at on public.checkin_misses (user_id, at);
alter table public.checkin_misses enable row level security;

-- 2. One check-in per calendar event, even if two people start it at the same
--    moment (two codes for one event would let someone get its points twice).
--    Skipped, not failed, if an event already has two; the result says so.
do $$
begin
  if not exists (
    select 1 from public.checkins where event_key is not null group by event_key having count(*) > 1
  ) then
    create unique index if not exists checkins_one_per_event on public.checkins (event_key) where event_key is not null;
  end if;
end $$;

-- 3. Only the app's server reads and writes the database (with the secret
--    key). Take away what Supabase gives the public key ("anon") and signed-in
--    Supabase users ("authenticated") by default, so a table is closed even if
--    row-level security were ever off. The secret key (service_role) keeps its
--    own access.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated, public;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated, public;
grant execute on all functions in schema public to service_role;

-- 4. The check-in code maker: a fixed search path (so it can't be pointed at
--    look-alike functions), and only the server can call it.
alter function public.new_checkin_code() set search_path = '';

-- What each part did.
select 'Wrong-code limit' as part,
  case when to_regclass('public.checkin_misses') is not null then 'done' else 'NOT DONE' end as result
union all
select 'One check-in per event',
  case when to_regclass('public.checkins_one_per_event') is not null then 'done'
       else 'skipped: an event already has two check-ins (tell Claude)' end
union all
select 'Tables closed to the public key',
  case when exists (
    select 1 from information_schema.role_table_grants
    where table_schema = 'public' and grantee in ('anon', 'authenticated')
  ) then 'NOT DONE' else 'done' end
union all
select 'Code maker closed to the public key',
  case when has_function_privilege('anon', 'public.new_checkin_code()', 'execute') then 'NOT DONE' else 'done' end
union all
select 'Tables without row-level security',
  coalesce((
    select string_agg(relname, ', ') from pg_class
    where relkind = 'r' and relnamespace = 'public'::regnamespace and not relrowsecurity
  ), 'none');
