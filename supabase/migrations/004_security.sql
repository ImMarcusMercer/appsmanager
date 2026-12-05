-- Apply after 001/002 (003 is the Supabase Storage-only migration).
alter table public.tester_registrations add column withdrawal_expires timestamptz not null default now()+interval '90 days';
create table public.registration_tokens(
 hash text primary key, registration_id uuid not null references public.tester_registrations(id) on delete cascade,
 expires_at timestamptz not null default now()+interval '90 days'
);
create table public.storage_deletions(
 id uuid primary key default gen_random_uuid(), storage_path text not null unique,
 created_at timestamptz not null default now()
);
alter table public.registration_tokens enable row level security;
alter table public.storage_deletions enable row level security;
revoke all on public.registration_tokens,public.storage_deletions from anon,authenticated;
grant all on public.registration_tokens,public.storage_deletions to service_role;

create function public.consume_quota(p_key text,p_limit integer,p_seconds integer) returns boolean
language plpgsql security definer set search_path=public as $$
declare v_hits integer;
begin
 if p_limit<1 or p_limit>10000 or p_seconds<1 or p_seconds>3600 then raise exception 'Invalid quota'; end if;
 insert into rate_limits(key,window_start,hits) values(p_key,now(),1)
 on conflict(key) do update set
 hits=case when rate_limits.window_start<=now()-make_interval(secs=>p_seconds) then 1 else rate_limits.hits+1 end,
 window_start=case when rate_limits.window_start<=now()-make_interval(secs=>p_seconds) then now() else rate_limits.window_start end
 returning hits into v_hits;
 return v_hits<=p_limit;
end $$;

create or replace function public.register_tester(p_app uuid,p_email text,p_verify text,p_withdraw text,p_payload jsonb) returns void
language plpgsql security definer set search_path=public as $$
declare v_id uuid;
begin
 perform 1 from apps where id=p_app and published and registration_enabled for share;
 if not found then raise exception 'Registration is closed for this app.'; end if;
 insert into tester_registrations(app_id,email,consent_version,verification_hash,verification_expires,withdrawal_hash)
 values(p_app,p_email,'2026-12-v2',p_verify,now()+interval '24 hours',p_withdraw)
 on conflict(app_id,normalized_email) do nothing returning id into v_id;
 if v_id is null then
  -- Public resubmissions cannot revoke any still-valid verification or withdrawal link.
  select id into v_id from tester_registrations where app_id=p_app and normalized_email=lower(trim(p_email))
  and status='unverified' and verification_expires<=now() for update;
  if v_id is null then return; end if;
  update tester_registrations set verification_hash=p_verify,verification_expires=now()+interval '24 hours' where id=v_id;
  update invitation_jobs set status='cancelled' where registration_id=v_id and kind='verification' and status in ('pending','processing','failed');
 end if;
 insert into registration_tokens(hash,registration_id) values(p_withdraw,v_id);
 insert into invitation_jobs(registration_id,kind,idempotency_key,payload)
 values(v_id,'verification','verify:'||v_id||':'||p_verify,p_payload);
end $$;

create or replace function public.use_registration_token(p_hash text,p_action text) returns boolean
language plpgsql security definer set search_path=public as $$
declare r tester_registrations;
begin
 if p_action='verify' then
  update tester_registrations set status='pending',verified_at=now(),verification_hash=null
  where verification_hash=p_hash and verification_expires>now() and status='unverified' returning * into r;
  if r.id is not null then
   update invitation_jobs set status='cancelled' where registration_id=r.id and kind='verification' and status in ('pending','processing');
   update invitation_jobs set payload='{}',message=null where registration_id=r.id and kind='verification';
  end if;
 elsif p_action='withdraw' then
  select * into r from tester_registrations where
   (withdrawal_hash=p_hash and withdrawal_expires>now()) or id in
   (select registration_id from registration_tokens where hash=p_hash and expires_at>now()) for update;
  if r.id is not null and r.status<>'withdrawn' then
   update tester_registrations set status='withdrawn',external_removal_required=(added_at is not null),verification_hash=null where id=r.id;
   update invitation_jobs set status='cancelled' where registration_id=r.id and status in ('pending','processing','failed');
   update invitation_jobs set payload='{}',message=null where registration_id=r.id;
  end if;
 else raise exception 'Invalid action'; end if;
 return r.id is not null;
end $$;

-- This RPC is the application's single transaction boundary for privileged mutations.
create function public.admin_mutate(p_admin uuid,p_operation text,p_id uuid,p_data jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_id uuid; v_path text; v_result jsonb;
begin
 perform 1 from admin_users where user_id=p_admin for share;
 if not found then raise exception 'Unauthorized'; end if;
 if p_operation='save_app' then
  if p_id is null then
   insert into apps(name,slug,summary,description,category,status,published,registration_enabled,package_name)
   values(p_data->>'name',p_data->>'slug',p_data->>'summary',p_data->>'description',p_data->>'category',p_data->>'status',
    (p_data->>'published')::boolean,(p_data->>'registration_enabled')::boolean,coalesce(p_data->>'package_name','')) returning id into v_id;
  else
   update apps set name=p_data->>'name',slug=p_data->>'slug',summary=p_data->>'summary',description=p_data->>'description',category=p_data->>'category',
   status=p_data->>'status',published=(p_data->>'published')::boolean,registration_enabled=(p_data->>'registration_enabled')::boolean,
   package_name=coalesce(p_data->>'package_name','') where id=p_id returning id into v_id;
  end if;
 elsif p_operation='save_email_template' then
  insert into email_templates(app_id,kind,subject,body) values(p_id,p_data->>'kind',p_data->>'subject',p_data->>'body')
  on conflict(app_id,kind) do update set subject=excluded.subject,body=excluded.body,updated_at=now(); v_id=p_id;
 elsif p_operation='save_testing_url' then
  insert into app_testing_config(app_id,testing_url) values(p_id,p_data->>'testing_url')
  on conflict(app_id) do update set testing_url=excluded.testing_url; v_id=p_id;
 elsif p_operation='add_image' then
  insert into app_assets(app_id,storage_path,alt_text) values(p_id,p_data->>'storage_path',coalesce(p_data->>'alt_text','')) returning id into v_id;
 elsif p_operation='remove_image' then
  delete from app_assets where id=p_id returning id,storage_path into v_id,v_path;
  if v_id is not null then insert into storage_deletions(storage_path) values(v_path) on conflict do nothing; end if;
 else raise exception 'Unsupported operation'; end if;
 if v_id is null then raise exception 'Record not found'; end if;
 insert into audit_logs(administrator_id,action,target_id) values(p_admin,p_operation,v_id);
 return jsonb_build_object('id',v_id);
end $$;

create function public.admin_export(p_admin uuid,p_app uuid,p_full boolean) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_rows jsonb;
begin
 perform 1 from admin_users where user_id=p_admin for share;
 if not found then raise exception 'Unauthorized'; end if;
 perform 1 from apps where id=p_app;
 if not found then raise exception 'App not found'; end if;
 select coalesce(jsonb_agg(to_jsonb(r) order by r.id),'[]'::jsonb) into v_rows from
 (select id,email,status,created_at from tester_registrations where app_id=p_app and (p_full or status in ('approved','added','invited'))) r;
 insert into audit_logs(administrator_id,action,target_id)
 values(p_admin,case when p_full then 'export_registrations_snapshot' else 'export_play_testers_snapshot' end,p_app);
 return v_rows;
end $$;

-- Mint a fresh invitation withdrawal link, so no plaintext token must survive in a sent verification job.
create function public.transition_tester_secure(p_id uuid,p_status text,p_admin uuid,p_withdraw text,p_url text) returns void
language plpgsql security definer set search_path=public as $$
begin
 perform transition_tester(p_id,p_status,p_admin);
 if p_status='added' then
  if p_withdraw is null or p_url is null then raise exception 'Withdrawal link required'; end if;
  insert into registration_tokens(hash,registration_id) values(p_withdraw,p_id);
  update invitation_jobs set payload=jsonb_set(payload,'{withdrawalUrl}',to_jsonb(p_url)) where registration_id=p_id and kind='invitation';
 end if;
end $$;

create function public.scrub_terminal_email() returns trigger language plpgsql set search_path=public as $$
begin
 if new.status in ('sent','failed','cancelled') then new.payload='{}'; new.message=null; end if;
 return new;
end $$;
create trigger scrub_terminal_email before insert or update on public.invitation_jobs for each row execute function public.scrub_terminal_email();
update public.invitation_jobs set payload='{}',message=null where status in ('sent','failed','cancelled');

create function public.maintain_privacy() returns void language plpgsql security definer set search_path=public as $$
begin
 -- Active access requiring Google Play removal is kept until the administrator confirms removal.
 update tester_registrations set status='withdrawn',external_removal_required=(added_at is not null),verification_hash=null
 where created_at<now()-interval '365 days' and status not in ('withdrawn','rejected');
 update invitation_jobs set status='cancelled' where registration_id in
 (select id from tester_registrations where status in ('withdrawn','rejected')) and status in ('pending','processing');
 update invitation_jobs set status='cancelled' where kind='verification' and registration_id in
 (select id from tester_registrations where status='unverified' and verification_expires<=now()) and status in ('pending','processing');
 delete from registration_tokens where expires_at<=now();
 delete from tester_registrations where not external_removal_required and
 ((status='unverified' and created_at<now()-interval '30 days') or created_at<now()-interval '365 days');
 delete from invitation_jobs where status in ('sent','failed','cancelled') and created_at<now()-interval '30 days';
 delete from audit_logs where created_at<now()-interval '365 days';
 delete from rate_limits where window_start<now()-interval '1 day';
end $$;

revoke all on function public.consume_quota(text,integer,integer),public.admin_mutate(uuid,text,uuid,jsonb),public.admin_export(uuid,uuid,boolean),
 public.transition_tester_secure(uuid,text,uuid,text,text),public.maintain_privacy(),public.scrub_terminal_email() from public,anon,authenticated;
grant execute on function public.consume_quota(text,integer,integer),public.admin_mutate(uuid,text,uuid,jsonb),public.admin_export(uuid,uuid,boolean),
 public.transition_tester_secure(uuid,text,uuid,text,text),public.maintain_privacy() to service_role;
