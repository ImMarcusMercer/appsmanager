create table public.app_assets (
 id uuid primary key default gen_random_uuid(), app_id uuid not null references public.apps(id) on delete cascade,
 storage_path text not null unique, alt_text text not null default '', display_order integer not null default 0,
 created_at timestamptz not null default now()
);
create table public.email_templates (
 app_id uuid not null references public.apps(id) on delete cascade,
 kind text not null check(kind in ('verification','invitation')),
 subject text not null check(length(subject) between 1 and 200),
 body text not null check(length(body) between 1 and 10000),
 updated_at timestamptz not null default now(), primary key(app_id,kind)
);
alter table public.app_assets enable row level security;
alter table public.email_templates enable row level security;
revoke all on public.app_assets,public.email_templates from anon,authenticated;
grant all on public.app_assets,public.email_templates to service_role;
grant select on public.app_assets to anon,authenticated;
create policy published_app_assets on public.app_assets for select to anon,authenticated using(exists(select 1 from public.apps where apps.id=app_assets.app_id and apps.published));
