-- Only the edge function (service role) may touch these tables.
create table public.push_key (id int primary key default 1 check (id = 1), public text not null, private text not null);
create table public.push_subs (
  endpoint text primary key,
  uid text not null,
  p256dh text not null,
  auth text not null,
  lang text not null default 'ml',
  updated_at timestamptz not null default now()
);
create index push_subs_uid on public.push_subs (uid);
-- One notification per booking / hand-over.
create table public.push_sent (id text primary key, at timestamptz not null default now());

alter table public.push_key enable row level security;
alter table public.push_subs enable row level security;
alter table public.push_sent enable row level security;
revoke all on public.push_key, public.push_subs, public.push_sent from anon, authenticated;
grant select, insert, update, delete on public.push_key, public.push_subs, public.push_sent to service_role;
