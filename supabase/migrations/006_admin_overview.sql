create function public.admin_overview(p_admin uuid) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_result jsonb;
begin
 perform 1 from admin_users where user_id=p_admin for share;
 if not found then raise exception 'Unauthorized'; end if;
 select jsonb_build_object(
  'apps',(select count(*) from apps),
  'published',(select count(*) from apps where published),
  'registrations',(select count(*) from tester_registrations),
  'pending',(select count(*) from tester_registrations where status='pending'),
  'queued',(select count(*) from invitation_jobs where status in ('pending','processing')),
  'per_app',coalesce((select jsonb_object_agg(app_id,n) from (select app_id,count(*) n from tester_registrations group by app_id) r),'{}'::jsonb)
 ) into v_result;
 return v_result;
end $$;
revoke all on function public.admin_overview(uuid) from public,anon,authenticated;
grant execute on function public.admin_overview(uuid) to service_role;
