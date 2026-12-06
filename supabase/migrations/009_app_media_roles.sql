alter table public.app_assets
  add column kind text not null default 'preview' check (kind in ('logo','preview'));

-- Previously the first uploaded image was the icon. Preserve that assignment.
with ordered as (
  select id, row_number() over (partition by app_id order by display_order,created_at,id) as position
  from public.app_assets
)
update public.app_assets a set kind=case when o.position=1 then 'logo' else 'preview' end,
  display_order=(o.position-1)::integer from ordered o where a.id=o.id;

create unique index app_assets_one_logo on public.app_assets(app_id) where kind='logo';

create function public.admin_add_asset(p_admin uuid,p_app uuid,p_storage_path text,p_alt text,p_kind text)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid; v_order integer;
begin
  perform 1 from admin_users where user_id=p_admin for share;
  if not found then raise exception 'Unauthorized'; end if;
  perform 1 from apps where id=p_app for update;
  if not found then raise exception 'App not found'; end if;
  if p_kind is null or p_kind not in ('logo','preview') or length(coalesce(p_alt,''))>200
     or p_storage_path is null or p_storage_path not like p_app::text||'/%'
     or p_storage_path !~ '^[a-f0-9-]{36}/[a-f0-9-]{36}\.webp$'
  then raise exception 'Invalid asset'; end if;
  if p_kind='logo' then
    insert into storage_deletions(storage_path)
      select storage_path from app_assets where app_id=p_app and kind='logo' on conflict do nothing;
    delete from app_assets where app_id=p_app and kind='logo';
  end if;
  select coalesce(max(display_order),-1)+1 into v_order from app_assets where app_id=p_app;
  insert into app_assets(app_id,storage_path,alt_text,display_order,kind)
    values(p_app,p_storage_path,coalesce(p_alt,''),v_order,p_kind) returning id into v_id;
  insert into audit_logs(administrator_id,action,target_id) values(p_admin,'upload_'||p_kind,v_id);
  return v_id;
end $$;
revoke all on function public.admin_add_asset(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.admin_add_asset(uuid,uuid,text,text,text) to service_role;
