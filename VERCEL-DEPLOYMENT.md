# Deploy FIND to Vercel

The source is prepared for deployment. No hosted project has been provisioned or deployed by this review. The local database, accounts and uploaded images are development data and are not migrated automatically.

## 1. Supabase

Use separate Supabase projects for Production and Preview. In each project's trusted SQL Editor, apply migrations `001_portal.sql` through `008_least_privilege.sql` in filename order, exactly once. Existing installations apply only unapplied migrations. `007_storage_access.sql` requires Supabase's real `storage.objects` table; it is intentionally skipped by the local backend. `008_least_privilege.sql` removes excess inherited table grants. Back up an existing production database before migrations.

Optionally run `supabase/seed.sql` in a new project to create the three test apps. Do not import `.data/` or local test credentials. Add production app content/images through the admin interface.

In Supabase Auth, enable email confirmation and TOTP MFA. Configure production SMTP for account confirmations, Auth rate limits, password policy and leaked-password protection where your plan supports it. Set Site URL to the canonical HTTPS domain; allow the exact `/auth/callback` redirect for that domain. Configure preview callbacks only in the separate preview project. Avoid production wildcard redirect URLs.

Create your own account, then provision its role using trusted SQL (replace the address):

```sql
insert into public.admin_users(user_id)
select id from auth.users where email = 'your-admin@example.com'
on conflict do nothing;
```

Confirm the intended user was granted the role. Sign in and enroll TOTP at `/account/security`. Production administration requires an MFA verification within the last 15 minutes. Public signup cannot grant this role. The local `admin:grant` command does not provision hosted admins.

## 2. Vercel project and environment

Import this directory as a Next.js project, through Git or the Vercel CLI. This workspace currently has no Git repository. The project pins Node.js **26.x**, installs with `npm ci --include=dev`, and builds with `npm run build`. Keep the default Next.js output settings and use the Node.js runtime with Fluid compute; email routes declare a maximum duration of 180 seconds. Verify your plan's function-duration limits. Choose a function region near Supabase in project settings.

Set these environment variables in Vercel before building:

| Variable | Value / scope |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Canonical HTTPS origin, no path/query. Production domain in Production; a stable preview domain in Preview. Forms require this exact origin. |
| `NEXT_PUBLIC_SUPABASE_URL` | Corresponding environment's Supabase HTTPS origin. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key, or legacy **anon** key; never the secret/service-role key. |
| `SUPABASE_SECRET_KEY` | Server-only Supabase secret/service-role key for that environment. |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Turnstile site key for the environment's hostname. |
| `TURNSTILE_SECRET_KEY` | Server-only matching Turnstile secret. |
| `CRON_SECRET` | Independently generated random secret, at least 32 characters. |
| `RATE_LIMIT_SECRET` | Different random secret, at least 32 characters. |
| `OPERATOR_NAME` | Actual operator name, displayed in the privacy policy. |
| `PRIVACY_CONTACT_EMAIL` | Working privacy contact. |
| `RESEND_API_KEY` | Production Resend API key. Not required in Preview. |
| `EMAIL_FROM` | Verified production sender, e.g. `FIND <hello@your-domain>`. |
| `EMAIL_DELIVERY_ENABLED` | `true` in Production after sender setup; `false` in Preview. Preview delivery is blocked even if set to true. |

Store server keys and secrets as Vercel **Secret** variables, scoped separately per environment, with production-value isolation where available. Never prefix a server secret with `NEXT_PUBLIC_`. Do not set `VERCEL` or `VERCEL_ENV` manually; Vercel supplies them. `TRUSTED_CLIENT_IP_HEADER` is unnecessary on Vercel.

The Next.js configuration rejects missing/unsafe deployment settings before a Vercel build proceeds. `npm run deploy:check` performs the same checks against the current process environment without displaying values. A local build without hosted credentials remains supported; it does not establish cloud readiness. Next.js loads local `.env*` files itself; the standalone checker reads exported process variables.

`.vercelignore` excludes private local files from uploads. Next.js tracing also excludes `.data/`, `.env*` and `.vercel/`; every build checks the generated trace manifests and fails if those paths are included. Do not deploy old prebuilt artifacts from before this patch.

## 3. Email scheduling — required before accepting registrations

The default configuration schedules privacy maintenance daily at 03:00 UTC (11:00 AM Manila; Hobby execution may vary within the hour). **It does not schedule email processing.** Verification links expire after 24 hours, so daily email processing is insufficient.

For Hobby, configure a trusted external scheduler to request `GET https://your-domain/api/cron/invitations` every five minutes with header `Authorization: Bearer <CRON_SECRET>`. Store that header as a scheduler secret, not in the URL. Allow at least 180 seconds for an invocation. Do not expose a deployment-protection bypass token in a public URL.

For Pro/Enterprise, alternatively add this second entry to `vercel.json`'s `crons` array and redeploy:

```json
{ "path": "/api/cron/invitations", "schedule": "*/5 * * * *" }
```

Vercel injects the bearer secret for its production cron invocations. This frequent schedule fails on Hobby; the checked-in configuration stays compatible with daily-only plans. A batch claims at most ten messages. Monitor backlog and delivery failures and adjust capacity for actual traffic. An admin can process a batch manually, but that is not a substitute for the production scheduler.

## 4. Launch checks

Run `npm test`, `npm run typecheck`, `npm run build`, and `npm audit`. Build artifacts must be newly generated after the exclusions patch.

On the deployed staging project, verify guest browsing and registration, actual Turnstile challenges, account confirmation/callback, ordinary-member denial of all admin pages/actions/APIs, MFA enrollment and expiration, image uploads and draft-image denial, safe CSV export, and the complete verification/review/invitation/withdrawal flow. Preview deliberately cannot send queue emails; validate real delivery on a separate controlled Production deployment with test recipients before opening public registrations.

Set `AUDIT_BASE_URL` to your deployed HTTPS origin and run `npm run security:http` for read-only unauthorized-access/header checks. These checks do not replace authenticated hosted tests. Enable Vercel Deployment Protection for previews. Check Supabase Security Advisor, backups and restore procedure, least-privilege team access, cron logs and queued failures. Configure request/traffic limits at the edge. Complete Google Play access removal when requested; that step remains an operator action.

## References

- [Vercel environment variables](https://vercel.com/docs/environment-variables)
- [Vercel Config and Secret variables](https://vercel.com/changelog/environment-variables-now-use-config-and-secret-types)
- [Vercel deployment exclusions](https://vercel.com/docs/deployments/vercel-ignore)
- [Vercel Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)
- [Vercel cron plan limits](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing)
- [Vercel cron authentication](https://vercel.com/docs/schedules/cron-jobs/manage-cron-jobs)
- [Supabase API permissions](https://supabase.com/docs/guides/api/securing-your-api)
- [Supabase Storage access control](https://supabase.com/docs/guides/storage/security/access-control)
