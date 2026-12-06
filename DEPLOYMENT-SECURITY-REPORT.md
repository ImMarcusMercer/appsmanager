# FIND deployment security report

Review date: December 5, 2026 (Asia/Manila).

## Gmail SMTP follow-up

Email delivery has subsequently changed from Resend to Gmail SMTP. Use `GMAIL_USER` and `GMAIL_APP_PASSWORD`; Resend settings below describe the earlier audit. Production/Preview delivery restrictions remain. Gmail does not provide Resend-style idempotency: a persisted `gmail-attempt:` marker prevents automatic replay after uncertain outcomes or crashed workers; only explicit SMTP rejections are eligible for automatic retry after a send attempt. Stable Message-ID values aid investigation but do not deduplicate delivery. Existing migrations 001 through 008 suffice. Current verification: 21 automated tests, typecheck and production build; actual Gmail acceptance and Supabase Auth SMTP still require account credentials and hosted tests. See the updated deployment guide.

Live Supabase credentials were subsequently found in the example environment template. They were moved to ignored `.env.local` without overwriting existing local entries, and the example was cleared. Rotate the exposed server secret and review any copies; moving it does not revoke it.

## Outcome

Completed a source, dependency, SQL-permission and local runtime security review and patched the confirmed issues below. Vercel configuration, environment validation, deployment exclusions and launch instructions are prepared. No critical vulnerability or admin authorization bypass was demonstrated. This does not certify the system free of vulnerabilities or establish the security of unconnected hosted services.

**Deployment status: repository prepared; hosted setup and integration verification remain required.** No live Vercel deployment, Supabase migration, provider configuration or external email delivery was performed. Hosted credentials and service settings were not validated by this review. The workspace has no Git repository. Real local application content and registrations were preserved; temporary smoke fixtures were removed.

## Findings and patches

Severity reflects impact and prerequisites, not proof of an internet attack.

| ID | Severity | Finding / evidence | Patch and status |
| --- | --- | --- | --- |
| DEP-01 | High, conditional on artifact disclosure | Production trace manifests included files from `.data/find`, the development PostgreSQL directory. Those files can contain registrations and local account/session data. This was a packaging disclosure risk; no public download endpoint was demonstrated. | Excluded `.data`, environment files and Vercel credentials from Next.js output tracing; added `.vercelignore` upload exclusions. Every build now inspects all generated trace manifests and blocks private local files. Rebuilt manifests passed. Do not deploy old prebuilt bundles. |
| DEP-02 | Medium, configuration dependent | `001_portal.sql` revoked only INSERT/UPDATE/DELETE on `apps`. Older Supabase ALL grants can leave TRUNCATE/REFERENCES/TRIGGER privileges; TRUNCATE is outside RLS. No SQL-execution path for a public caller was found. | New `008_least_privilege.sql` resets browser/PUBLIC grants for application tables and restores only SELECT on published catalog tables. Tested using simulated broad Supabase defaults. Apply this migration to each hosted database. |
| DEP-03 | Medium, configuration dependent | A private image bucket alone cannot negate existing permissive `storage.objects` policies. A reused project could permit direct browser reads/writes that bypass the app's draft-image checks. No hosted policies were available to inspect. | New `007_storage_access.sql` adds a restrictive browser policy for `app-images`; authorized service-role requests continue working and unrelated buckets retain their policies. Tests demonstrate denial of read/insert/update/delete even with an existing broad allow policy. Apply the migration in Supabase. |
| DEP-04 | Medium | Hosted builds lacked a configuration gate for protection settings, origin safety, minimum secret length, secret reuse and accidental placement of the Supabase server key in the public key variable. | Vercel builds now fail with variable names only when settings are invalid. Runtime email/callback origins require HTTPS without credentials/path/query. Added `deploy:check`; tested absent settings, bad origins, shared/short secrets and service-role public keys. Length validation does not establish entropy: generate random secrets. |
| DEP-05 | Medium, configuration dependent | The email worker previously sent messages whenever a Resend key/sender existed, including a Vercel preview using copied production credentials. | Vercel Preview cannot process outbound mail. Production/non-Vercel hosted delivery requires explicit `EMAIL_DELIVERY_ENABLED=true`. The guard runs before maintenance or job claims. Local messages stay in the local outbox. Hosted staging must still use an isolated database. |
| DEP-06 | Low / hardening | Supabase SSR session cookies did not explicitly request Secure/HttpOnly flags; repeated cookie-refresh callbacks recreated the response and could discard earlier pending cookies. | Both server/proxy clients now use HttpOnly, SameSite=Lax and production Secure cookies; proxy response recreation preserves prior cookies. The app uses server-side Supabase clients only. Actual hosted confirmation/MFA/refresh must be verified after deployment. |
| DEP-07 | Low | Local image unlink swallowed every filesystem error, allowing maintenance to discard the retry entry despite failed deletion. | Ignore only ENOENT (already deleted); permission/I/O failures propagate so the durable cleanup entry remains. Tests exercise ENOENT, EACCES, EPERM and EIO. |
| DEP-08 | Low | Proxy exclusions matched path prefixes such as `/media-missing` and a nonliteral favicon pattern, omitting CSP from unrelated responses. Independent admin authorization was not bypassed. | Narrowed exclusions to actual Next assets/optimizer paths and the literal favicon. Media responses and similarly named 404s pass through the proxy. HTTP regressions passed. |
| DEP-09 | Operational launch blocker | Only daily privacy maintenance was scheduled. Email jobs otherwise required an admin action; registrations could expire before their verification email was processed. | Deployment guide specifies five-minute authenticated external scheduling for Hobby, or an additional Vercel cron entry for Pro/Enterprise. Default daily configuration remains plan compatible. **Configure and observe the scheduler before launch.** |

## Scope reviewed

- All App Router pages and API endpoints; Server Actions; auth callback, member account and MFA flows.
- Trusted admin membership checks and recent MFA; forged cookies/role headers; direct API/action calls; draft media authorization; account email ownership checks.
- Supabase service-key boundaries, RLS/grants, SECURITY DEFINER RPC permissions, transaction/audit behavior and parameterized local queries.
- Public registration consent/validation, quotas and trusted client IP handling, Turnstile verification, duplicate submissions, capability-link lifetime and withdrawal.
- Decoded image limits/re-encoding, private storage paths and deletion retries; CSV formula handling and plain-text email template rendering.
- Queue leases, cancellation, retries, provider idempotency, privacy retention and authenticated cron handlers.
- Production CSP/nonces, cache controls, referrer policy, frame protection, HSTS, deployment tracing, secret patterns and dependency advisories.

Existing server-side admin guards remain in each admin page, action and API. Ordinary signup cannot create an admin role. Privileged RPCs deny anon/authenticated execution; admin mutations and export preparation audit atomically. Registration links are random 256-bit capabilities stored as hashes; public GET requests do not mutate registrations. These controls were reviewed and regression tested rather than replaced.

## Verification

| Check | Result |
| --- | --- |
| `npm test` | 17 tests passed, including SQL lifecycle/permissions, recent MFA, quota separation, registration-link preservation, audit rollback, image decoding, CSV/templates and new deployment/storage tests. |
| `npm run typecheck` | Passed. |
| `npm run build` | Production build passed. Post-build inspection passed for 31 trace manifests with no private local files included. |
| Vercel build with missing production settings | Rejected before compilation as intended; no secret values printed. |
| `npm run security:http` | Passed against the local development server and the compiled production server. Includes forged-session/admin-route denial, protected cron/queue endpoints, fresh CSP nonces and excluded-prefix regressions. |
| Authenticated local workflow smoke test | Passed: guest browsing, member signup, admin app creation, templates, registration/verification, CSV, uploads, draft-image authorization, withdrawal/deletion and session revocation. Used temporary fixtures and local outbox only. |
| `npm audit` | Zero known dependency advisories at review time. This is advisory-database coverage, not a guarantee against unknown issues. |
| Source secret-pattern scan | No matching Resend keys, Supabase secret keys or private-key headers in scanned source/public/config files. Local data, generated output and dependencies were excluded from this source scan. This is not a historical Git/credential audit. |

The initial workflow attempt used a stale/empty fixture credential file and stopped at the test harness. Fresh temporary credentials were prepared offline; the full workflow then passed and those fixtures were cleaned up. No production authentication claim is based on the local development admin's MFA exemption.

## Remaining hosted checks and risks

1. Apply unapplied migrations through 008 in isolated Preview and Production Supabase projects. The patches are not effective in a hosted database until applied. Inspect any unrelated existing database functions/policies and run Supabase Security Advisor.
2. Supply environment-specific keys, actual operator/contact details, canonical HTTPS domain, verified Resend sender and Turnstile hostname configuration. Configure Auth confirmations, SMTP, password/rate policies and exact callbacks. Never reuse the production backend in Preview.
3. Verify hosted Secure/HttpOnly cookies, Auth callback/refresh, TOTP enrollment and the 15-minute admin reauthentication window with real Supabase. Test ordinary-member denial through pages, APIs and copied Server Action identifiers.
4. Configure the email scheduler, observe actual delivery and failed/backlogged jobs, and test the full invitation/withdrawal lifecycle on a controlled deployment. Queue sends are batched; provider acceptance is not inbox delivery. Sending and an external withdrawal can race across services; cancellation/leases/idempotency reduce risk but cannot make a provider send atomic with a database transaction.
5. Set deployment protection, team permissions, edge traffic/body limits, alerts and backup/restore procedures in the hosting/provider dashboards. Rate limits and CAPTCHA reduce abuse; they do not eliminate distributed attacks or resource exhaustion.
6. Confirm provider logs/backups/retention and privacy text for the actual operation. Capability URLs may appear in browser history and infrastructure logs; no-referrer/no-store controls do not erase those copies. Google Play access removal remains an operator task that must be completed and confirmed.

Inline styles remain allowed by CSP for the current UI. Third-party Google Fonts and Turnstile remain explicit dependencies. No penetration test against a public production deployment, live cloud-policy scan, external provider assessment or account recovery exercise was performed.

Follow [VERCEL-DEPLOYMENT.md](VERCEL-DEPLOYMENT.md) for setup and launch validation. The earlier report in [SECURITY-AUDIT.md](SECURITY-AUDIT.md) is historical.

## Technical references

- [Supabase API grants and default privileges](https://supabase.com/docs/guides/api/securing-your-api)
- [PostgreSQL RLS exclusions for TRUNCATE/REFERENCES](https://www.postgresql.org/docs/18/ddl-rowsecurity.html)
- [Supabase Storage access control](https://supabase.com/docs/guides/storage/security/access-control)
- [Vercel ignored deployment files](https://vercel.com/docs/deployments/vercel-ignore)
- [Vercel cron scheduling limits](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing)
