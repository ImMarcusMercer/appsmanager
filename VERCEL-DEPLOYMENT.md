# Deploy FIND to Vercel

The source is prepared for deployment. No hosted project has been provisioned or deployed by this review. The local database, accounts and uploaded images are development data and are not migrated automatically.

## 1. Supabase

Use separate Supabase projects for Production and Preview. In each project's trusted SQL Editor, apply migrations `001_portal.sql` through `009_app_media_roles.sql` in filename order, exactly once. Existing installations apply only unapplied migrations. `007_storage_access.sql` requires Supabase's real `storage.objects` table; it is intentionally skipped by the local backend. `008_least_privilege.sql` removes excess inherited table grants. Back up an existing production database before migrations.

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
| `GMAIL_USER` | Production Gmail or Google Workspace address. Not required in Preview. |
| `GMAIL_APP_PASSWORD` | 16-character Google App Password; enable 2-Step Verification first. Not your regular Google password. Not required in Preview. |
| `EMAIL_DELIVERY_ENABLED` | `true` in Production after Gmail setup; `false` in Preview. Preview delivery is blocked even if set to true. |

Store server keys and secrets as Vercel **Secret** variables, scoped separately per environment, with production-value isolation where available. Never prefix a server secret with `NEXT_PUBLIC_`. Do not set `VERCEL` or `VERCEL_ENV` manually; Vercel supplies them. `TRUSTED_CLIENT_IP_HEADER` is unnecessary on Vercel.

The Next.js configuration rejects missing/unsafe deployment settings before a Vercel build proceeds. `npm run deploy:check` performs the same checks against the current process environment without displaying values. A local build without hosted credentials remains supported; it does not establish cloud readiness. Next.js loads local `.env*` files itself; the standalone checker reads exported process variables.

`.vercelignore` excludes private local files from uploads. Next.js tracing also excludes `.data/`, `.env*` and `.vercel/`; every build checks the generated trace manifests and fails if those paths are included. Do not deploy old prebuilt artifacts from before this patch.

## Turnstile existing widget

The project uses existing widget sitekey `0x4AAAAAAGgna2yGpyRasjjr`. Set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` to that public value in Vercel and `TURNSTILE_SECRET_KEY` to its matching secret. Keep the secret server-only. The canonical production origin is `https://find-ph.vercel.app`; set `NEXT_PUBLIC_SITE_URL` accordingly. Cloudflare's saved widget Hostnames must include `find-ph.vercel.app`, and Managed mode is supported. Local testing with the real widget additionally requires a local hostname in the widget settings, but the production backend accepts only the hostname from its own canonical origin.

The forms bind tokens to `registration`, `signin`, `signup`, or `mfa`. The existing Server Action gates check strict Siteverify success, that exact action and the deployment's exact hostname before continuing. Invalid/missing/oversized tokens, failed HTTP responses and network/JSON failures are rejected. Each active form owns its widget ID, resets consumed tokens after submission results, and offers a retry with readable errors on challenge failure.

Changing a public sitekey in Vercel requires a rebuild/redeploy. Deploy frontend and backend action checks together. After deployment, test a fresh challenge and one successful protected submission, then confirm replay rejection using the same token. Automated tests mock provider responses and do not establish live widget/domain/secret correctness. Cloudflare's token-reuse checks can take time to converge; allow at least five seconds before a replay test. No new widget was created or secret retrieved/rotated by this integration update. No Wrangler installation or Cloudflare account-level update was performed.

Server logs use `submission_security_rejected` with only the form scope and a safe reason: for example `origin_mismatch`, `quota_database_error`, `quota_exceeded`, `siteverify_invalid-input-secret`, `action_mismatch`, or `hostname_mismatch`. They never include submitted credentials, email addresses, tokens, secret values, or raw provider responses. A successful browser challenge can still be rejected by these server-side controls. If the auth callback redirects to a different domain, correct `NEXT_PUBLIC_SITE_URL` in Vercel and redeploy; keep origin verification enabled.

## Gmail setup

Enable Google 2-Step Verification, then create an [App Password](https://myaccount.google.com/apppasswords) named FIND. Some account policies disable App Passwords; check your Google account/Workspace administrator if the option is unavailable. Store it as `GMAIL_APP_PASSWORD`; spaces in Google's grouped display are accepted and removed. Use the same address as `GMAIL_USER`. FIND sends as `FIND <GMAIL_USER>` through `smtp.gmail.com:465` with certificate-verified TLS. No custom domain or Resend account is required. Remove obsolete `RESEND_API_KEY` and `EMAIL_FROM` variables from Vercel.

Supabase Auth sends account-confirmation messages separately from FIND's registration/invitation queue. To send those through Gmail too, configure Supabase Auth custom SMTP: host `smtp.gmail.com`, port `465`, username your Gmail address, password the App Password, sender email that same address, sender name FIND. Verify account-confirmation delivery separately.

Gmail enforces account sending limits and can reject automated sign-ins. Monitor failed jobs and Gmail account security notices. Gmail SMTP has no idempotency key: uncertain delivery is held for review rather than automatically resent. Check Gmail Sent and the recipient before manually retrying. Never simply clear the `gmail-attempt:` marker on a job that might already have been sent. Gmail itself needs no extra schema migration; app logo/preview separation requires migration 009. Local development without Supabase still uses its outbox and sends no real mail.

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

- [Google App Passwords](https://support.google.com/accounts/answer/185833)
- [Supabase custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)

## App logos and previews

Apply `supabase/migrations/009_app_media_roles.sql` before deploying the separate-media UI. Existing installations apply only migration 009 if 001 through 008 are already applied. The migration preserves the former first image of each app as its logo; remaining images become previews. New apps offer separate logo and preview uploads, and existing apps have separate management sections. Replacing a logo is audited atomically and queues its old file for deletion. Cover selection is first preview, then logo, then fallback artwork. Local development applies migration 009 automatically when its embedded backend starts.
