create function public.admin_delete_registration(p_admin uuid,p_id uuid) returns void
language plpgsql security definer set search_path=public as $$
begin
 perform 1 from admin_users where user_id=p_admin for share;
 if not found then raise exception 'Unauthorized'; end if;
 perform 1 from tester_registrations where id=p_id and status in ('withdrawn','rejected') and not external_removal_required for update;
 if not found then raise exception 'Withdraw or reject registration and confirm external access removal before deletion'; end if;
 if to_regclass('public.local_outbox') is not null then
  execute 'delete from public.local_outbox where job_id in (select id from public.invitation_jobs where registration_id=$1)' using p_id;
 end if;
 delete from tester_registrations where id=p_id;
 insert into audit_logs(administrator_id,action,target_id) values(p_admin,'delete_registration',p_id);
end $$;
revoke all on function public.admin_delete_registration(uuid,uuid) from public,anon,authenticated;
grant execute on function public.admin_delete_registration(uuid,uuid) to service_role;
