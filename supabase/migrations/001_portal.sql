create extension if not exists pgcrypto;

create table public.apps (
 id uuid primary key default gen_random_uuid(), slug text unique not null,
 name text not null, summary text not null, description text not null, category text not null,
 status text not null check (status in ('Coming Soon','Closed Testing','Open Testing','Released','Testing Closed')),
 published boolean not null default false, registration_enabled boolean not null default false,
 package_name text not null default '', created_at timestamptz not null default now()
);
create table public.admin_users (user_id uuid primary key references auth.users(id) on delete cascade);
create table public.app_testing_config (app_id uuid primary key references public.apps(id), testing_url text not null check (testing_url ~ '^https://play.google.com/apps/testing/[A-Za-z0-9_.]+$'));
create table public.tester_registrations (
 id uuid primary key default gen_random_uuid(), app_id uuid not null references public.apps(id),
 email text not null, normalized_email text generated always as (lower(trim(email))) stored,
 status text not null default 'unverified' check (status in ('unverified','pending','approved','added','invited','rejected','withdrawn')),
 consent_version text not null, consent_at timestamptz not null default now(), verified_at timestamptz,
 verification_hash text unique, verification_expires timestamptz, withdrawal_hash text unique not null,
 added_at timestamptz, invited_at timestamptz, external_removal_required boolean not null default false,
 created_at timestamptz not null default now(), unique(app_id,normalized_email)
);
create table public.invitation_jobs (
 id uuid primary key default gen_random_uuid(), registration_id uuid not null references public.tester_registrations(id) on delete cascade,
 kind text not null check(kind in ('verification','invitation')), idempotency_key text not null unique,
 payload jsonb not null, status text not null default 'pending' check(status in ('pending','processing','sent','failed','cancelled')),
 attempts integer not null default 0, available_at timestamptz not null default now(), claimed_at timestamptz,
 lease_token uuid, first_attempt_at timestamptz, message jsonb, provider_message_id text, last_error text, created_at timestamptz not null default now()
);
create index jobs_queue on public.invitation_jobs(status,available_at);
create index registrations_app_status on public.tester_registrations(app_id,status);
create table public.audit_logs (id bigint generated always as identity primary key, administrator_id uuid references auth.users(id), action text not null, target_id uuid, created_at timestamptz not null default now());
create table public.rate_limits (key text primary key, window_start timestamptz not null, hits integer not null);

alter table public.apps enable row level security;
alter table public.admin_users enable row level security;
alter table public.app_testing_config enable row level security;
alter table public.tester_registrations enable row level security;
alter table public.invitation_jobs enable row level security;
alter table public.audit_logs enable row level security;
alter table public.rate_limits enable row level security;
create policy published_apps on public.apps for select to anon,authenticated using (published);
revoke all on public.admin_users,public.app_testing_config,public.tester_registrations,public.invitation_jobs,public.audit_logs,public.rate_limits from anon,authenticated;
revoke insert,update,delete on public.apps from anon,authenticated;
grant select on public.apps to anon,authenticated;
grant all on public.apps,public.admin_users,public.app_testing_config,public.tester_registrations,public.invitation_jobs,public.audit_logs,public.rate_limits to service_role;
grant usage,select on sequence public.audit_logs_id_seq to service_role;

create function public.consume_rate_limit(p_key text) returns boolean language plpgsql security definer set search_path = public as $$
declare v_hits integer;
begin
 insert into rate_limits(key,window_start,hits) values(p_key,now(),1)
 on conflict(key) do update set
 hits=case when rate_limits.window_start < now()-interval '1 hour' then 1 else rate_limits.hits+1 end,
 window_start=case when rate_limits.window_start < now()-interval '1 hour' then now() else rate_limits.window_start end
 returning hits into v_hits;
 delete from rate_limits where window_start < now()-interval '2 days';
 return v_hits <= 10;
end $$;

create function public.register_tester(p_app uuid,p_email text,p_verify text,p_withdraw text,p_payload jsonb) returns void language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
 perform 1 from apps where id=p_app and published and registration_enabled for share;
 if not found then raise exception 'Registration is closed for this app.'; end if;
 insert into tester_registrations(app_id,email,consent_version,verification_hash,verification_expires,withdrawal_hash)
 values(p_app,p_email,'2026-11-v1',p_verify,now()+interval '24 hours',p_withdraw)
 on conflict(app_id,normalized_email) do nothing returning id into v_id;
 if v_id is null then
  -- Allow safe recovery of expired/unreceived verification emails, at most once per five minutes.
  select id into v_id from tester_registrations
  where app_id=p_app and normalized_email=lower(trim(p_email)) and status='unverified'
  and verification_expires<=now()+interval '23 hours 55 minutes' for update;
  if v_id is null then return; end if;
  update tester_registrations set verification_hash=p_verify,verification_expires=now()+interval '24 hours',withdrawal_hash=p_withdraw where id=v_id;
  update invitation_jobs set status='cancelled',payload='{}',message=null where registration_id=v_id and kind='verification' and status in ('pending','processing','failed');
 end if;
 insert into invitation_jobs(registration_id,kind,idempotency_key,payload) values(v_id,'verification','verify:'||v_id||':'||p_verify,p_payload);
end $$;

create function public.use_registration_token(p_hash text,p_action text) returns boolean language plpgsql security definer set search_path = public as $$
declare r tester_registrations;
begin
 if p_action='verify' then
  update tester_registrations set status='pending',verified_at=now(),verification_hash=null
  where verification_hash=p_hash and verification_expires>now() and status='unverified' returning * into r;
 elsif p_action='withdraw' then
  select * into r from tester_registrations where withdrawal_hash=p_hash for update;
  if r.id is not null then
   update tester_registrations set status='withdrawn',external_removal_required=(added_at is not null),verification_hash=null where id=r.id;
   update invitation_jobs set status='cancelled',payload='{}',message=null where registration_id=r.id and status in ('pending','processing','failed');
   update invitation_jobs set payload='{}',message=null where registration_id=r.id and status='sent';
  end if;
 else raise exception 'Invalid action'; end if;
 return r.id is not null;
end $$;

create function public.transition_tester(p_id uuid,p_status text,p_admin uuid) returns void language plpgsql security definer set search_path = public as $$
declare r tester_registrations; v_url text;
begin
 if not exists(select 1 from admin_users where user_id=p_admin) then raise exception 'Unauthorized'; end if;
 select * into r from tester_registrations where id=p_id for update;
 if not found then raise exception 'Registration not found'; end if;
 if p_status='approved' and r.status='pending' then
  update tester_registrations set status='approved' where id=p_id;
 elsif p_status='rejected' and r.status in ('pending','approved','added') then
  update tester_registrations set status='rejected',external_removal_required=(added_at is not null) where id=p_id;
  update invitation_jobs set status='cancelled',payload='{}',message=null where registration_id=p_id and status in ('pending','processing','failed');
 elsif p_status='added' and r.status='approved' then
  select testing_url into v_url from app_testing_config where app_id=r.app_id;
  if v_url is null then raise exception 'Configure the Google Play testing URL first.'; end if;
  update tester_registrations set status='added',added_at=now() where id=p_id;
  insert into invitation_jobs(registration_id,kind,idempotency_key,payload)
  values(p_id,'invitation','invite:'||p_id,jsonb_build_object('testingUrl',v_url,'withdrawalUrl',
    (select payload->>'withdrawalUrl' from invitation_jobs where registration_id=p_id and kind='verification' and payload->>'withdrawalUrl' is not null order by created_at desc limit 1)));
 elsif p_status='removal_confirmed' and r.external_removal_required then
  update tester_registrations set external_removal_required=false where id=p_id;
 else raise exception 'Invalid status transition'; end if;
 insert into audit_logs(administrator_id,action,target_id) values(p_admin,p_status,p_id);
end $$;

create function public.claim_email_jobs() returns setof public.invitation_jobs language plpgsql security definer set search_path = public as $$
begin
 update invitation_jobs set status='failed',last_error='Retry limit or safe retry window reached',payload=jsonb_build_object('withdrawalUrl',payload->>'withdrawalUrl'),message=null
 where (attempts>=5 or first_attempt_at<now()-interval '23 hours') and (status='pending' or (status='processing' and claimed_at<now()-interval '5 minutes'));
 return query
 update invitation_jobs j set status='processing',claimed_at=now(),first_attempt_at=coalesce(first_attempt_at,now()),lease_token=gen_random_uuid(),attempts=attempts+1
 where j.id in (select id from invitation_jobs where attempts<5 and
 ((status='pending' and available_at<=now()) or (status='processing' and claimed_at<now()-interval '5 minutes'))
 order by created_at for update skip locked limit 10)
 returning j.*;
end $$;

create function public.finish_email_job(p_job uuid,p_lease uuid,p_provider text) returns boolean language plpgsql security definer set search_path = public as $$
declare v_registration uuid; j invitation_jobs;
begin
 select registration_id into v_registration from invitation_jobs where id=p_job;
 -- Use the same lock order as withdrawal/approval: registration, then job.
 perform 1 from tester_registrations where id=v_registration for update;
 update invitation_jobs set status='sent',provider_message_id=p_provider,last_error=null,message=null,
 payload=case when kind='verification' then jsonb_build_object('withdrawalUrl',payload->>'withdrawalUrl') else '{}'::jsonb end
 where id=p_job and lease_token=p_lease and status='processing' returning * into j;
 if not found then return false; end if;
 if j.kind='invitation' then
  update tester_registrations set status='invited',invited_at=now() where id=v_registration and status='added';
 end if;
 return true;
end $$;

-- Only trusted server code may call privileged functions; never expose these to browser roles.
revoke all on function public.consume_rate_limit(text),public.register_tester(uuid,text,text,text,jsonb),public.use_registration_token(text,text),public.transition_tester(uuid,text,uuid),public.claim_email_jobs(),public.finish_email_job(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.consume_rate_limit(text),public.register_tester(uuid,text,text,text,jsonb),public.use_registration_token(text,text),public.transition_tester(uuid,text,uuid),public.claim_email_jobs(),public.finish_email_job(uuid,uuid,text) to service_role;
