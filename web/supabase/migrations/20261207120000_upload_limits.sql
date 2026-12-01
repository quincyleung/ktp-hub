-- KTP Hub: limits on photo and file uploads, and clearing out old ones.
-- Safe to run more than once. Only the app's server can use these.

-- How much one person has in the post-files bucket (their folder is
-- "uploads/<their id>/"): everything, and what isn't on a post yet.
create or replace function public.upload_usage(p_folder text)
returns table (total bigint, unposted bigint)
language sql stable set search_path = ''
as $$
  select
    coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint,
    coalesce(sum((o.metadata ->> 'size')::bigint) filter (where a.path is null), 0)::bigint
  from storage.objects o
  left join public.post_attachments a on a.path = o.name
  where o.bucket_id = 'post-files' and starts_with(o.name, p_folder)
$$;

-- Uploads that never made it onto a post, oldest first: the app deletes them
-- a day after they were uploaded.
create or replace function public.stale_uploads(p_before timestamptz, p_limit int default 200)
returns setof text
language sql stable set search_path = ''
as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'post-files'
    and o.created_at < p_before
    and not exists (select 1 from public.post_attachments a where a.path = o.name)
  order by o.created_at
  limit least(greatest(p_limit, 1), 500)
$$;

-- Only the server (the secret key) can call them.
revoke all on function public.upload_usage(text) from public, anon, authenticated;
revoke all on function public.stale_uploads(timestamptz, int) from public, anon, authenticated;
grant execute on function public.upload_usage(text) to service_role;
grant execute on function public.stale_uploads(timestamptz, int) to service_role;

-- New functions are callable by everyone unless taken away; the earlier
-- security migration could only take away what Supabase adds, so new ones
-- start closed from now on.
alter default privileges revoke execute on functions from public;

-- Check: both should say false.
select
  has_function_privilege('anon', 'public.upload_usage(text)', 'execute') as anon_can_see_usage,
  has_function_privilege('anon', 'public.stale_uploads(timestamptz, int)', 'execute') as anon_can_list_uploads;
