-- The chapter's private links (Slack, the Messenger group chat), kept here
-- instead of in the app's code because the code is public. Only the server
-- reads them (no policies, so the public key can't), and only members get
-- them in the profile menu's Quick links. Add or change one in the SQL Editor:
--   insert into public.chapter_links (key, url) values ('slack', 'https://…')
--   on conflict (key) do update set url = excluded.url, updated_at = now();
create table if not exists public.chapter_links (
  key text primary key check (key in ('slack', 'messenger')),
  url text not null check (url ~ '^https://'),
  updated_at timestamptz not null default now()
);

alter table public.chapter_links enable row level security;
