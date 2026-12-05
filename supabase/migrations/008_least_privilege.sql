-- Older Supabase projects can grant ALL table privileges by default. RLS does
-- not govern TRUNCATE/REFERENCES. Reset grants, then allow only public reads.
revoke all on public.apps, public.app_assets, public.admin_users,
  public.app_testing_config, public.tester_registrations, public.invitation_jobs,
  public.audit_logs, public.rate_limits, public.email_templates,
  public.registration_tokens, public.storage_deletions
  from public, anon, authenticated;
grant select on public.apps, public.app_assets to anon, authenticated;
-- Their existing SELECT policies expose only published apps/assets.
