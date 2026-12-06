# FIND

Deployment instructions: [VERCEL-DEPLOYMENT.md](VERCEL-DEPLOYMENT.md). Latest audit and patches: [DEPLOYMENT-SECURITY-REPORT.md](DEPLOYMENT-SECURITY-REPORT.md).

## The Discovery Experience

The public site uses a forest-green editorial design with an ecosystem hero, themed app artwork, live catalog search/category/availability filters, responsive product pages, early-access registration, and an account center. App logos and preview images have separate upload sections. Logos appear as app icons; the first preview is used as the cover, falling back to the logo when no previews exist. Only previews appear in the gallery. Missing images use abstract artwork, not fabricated screenshots. Account registration history is shown only when the signed-in account's email ownership is verified; unverified development accounts see a discovery-oriented empty state. Admin pages retain all role/MFA checks and add exact overview counts, searchable app management, app-specific registrations, and native confirmation dialogs for destructive actions.

Colors, type, spacing, surfaces, and motion live in `src/app/globals.css`. Motion respects `prefers-reduced-motion`; image loading uses real media skeletons. UI components remain in `src/components/`. No runtime dependency was added for the redesign.

For optional headless Chrome review with screenshots, prepare the smoke-test admin as below, run the dev server, and execute:

```sh
npm exec --yes --package=playwright --package=axe-core -- node scripts/ui-review.cjs
```

This runs in an isolated profile, writes screenshots under ignored `.data/`, tests filters, menus, dialogs, keyboard behavior, reduced motion, and responsive overflow, and runs axe WCAG A/AA checks when axe-core is supplied. It does not install a runtime dependency. Hosted Supabase MFA/Turnstile remain staging checks; the local review uses temporary test credentials and never sends external email. Clean up test fixtures after stopping the server.

App catalog and beta registration portal. Next.js, TypeScript, Supabase, and Vercel; includes a persistent local development backend.

## Start locally

```sh
npm install
npm run dev
```

On Windows PowerShell, use `npm.cmd` if execution policy blocks `npm`. Open http://localhost:3000.

The development server binds only to `127.0.0.1`. Do not tunnel or expose the local backend to untrusted networks. Local mode is disabled in production, including when an old `FIND_LOCAL` variable is present.

Without Supabase configuration, development mode uses embedded PostgreSQL (PGlite). Data persists under ignored `.data/`. The database automatically applies migrations and seeds **BHFind**, **FoodFIND**, and **Mortal Blade** once. All three start without images. There are no hardcoded fallback app cards. Local data and accounts are separate from Supabase; configuring Supabase does not automatically migrate local content.

## Accounts and roles

Browsing, app details, and tester registration are available without signing in. Visitors can optionally create an account at `/sign-up`, sign in at `/sign-in`, and sign out. Public signup always creates an ordinary member. Role decisions use the trusted `admin_users` table; request fields and user metadata cannot grant administrator privileges.

To set up the local administrator:

1. Start the server and create your account through **Sign up**.
2. Stop the server, then run the following in this project directory using that account's email:

```sh
npm run admin:grant -- you@example.com
```

3. Restart the server and sign in. **Admin** opens `/admin`.

There are no default passwords or HTTP role-grant endpoints. The grant command operates directly on the local database while the server is stopped. Keep `.data/` private. Local passwords use scrypt; sessions use opaque random cookies, hashed server-side session records, expiry, and logout revocation. Local account signup is immediate; production email confirmation uses Supabase Auth. Admin navigation appears only for admins; unauthorized admin pages and endpoints return a generic 404. Every admin page checks access before reading data, and every admin mutation/API checks access independently.

Supabase-backed administrators must enroll and verify a TOTP authenticator at `/account/security`. The central server guard requires verified AAL2 claims with an MFA event in the last 15 minutes for pages, APIs, mutations, exports, and draft images. Expired admin pages redirect admins to re-verification; APIs fail closed. Ordinary members cannot access the setup page. This requirement has no environment-variable bypass; only the localhost-only development backend is exempt. Enable TOTP enrollment/challenge in Supabase before rollout. Lost-factor recovery is a trusted operator operation in Supabase, not a public role/MFA-reset endpoint.

## App Management

- **Add app**: app name, full description, separate optional logo and preview uploads, short description, slug, category, status, publication, and registration availability. Short description and slug are generated when left blank.
- **Edit app**: update details, publish/unpublish, add/remove images, set the Google Play testing URL.
- **Logos and preview images**: PNG, JPEG, or WebP, up to 3 MB and 4096 × 4096 pixels. Upload one at a time; gallery supports multiple images. Images are fully decoded, stripped of metadata, and re-encoded to WebP with processing limits. Draft images require verified administrator access. Metadata changes and audit records commit together. File removal uses a durable cleanup queue if storage deletion fails.
- **Email templates**: separate verification and invitation templates for every app, with a live plain-text preview. Supported variables: `{{app_name}}`, `{{email}}`, `{{verification_url}}`, `{{testing_url}}`, `{{withdrawal_url}}`. Required action and withdrawal links cannot be omitted. Changes affect messages that have not been snapshotted for their first send attempt.
- **Registrations**: each app has a private, paginated list with status filtering, approvals, rejections, and access/removal confirmations.
- **Export CSV**: download all registrations with status and date, or an approved Play tester email list. Full CSV protects spreadsheet formula prefixes. Play-list export includes approved/added/invited addresses and excludes formula-prefixed addresses, which must be reviewed manually.

## Tester workflow and email

Register interest → verify email → administrator review → approve → add in Google Play Console → confirm added in FIND → invitation queued.

Verification links expire in 24 hours. Guest resubmissions do not replace a still-valid link. A fresh verification is queued only after expiration, and existing withdrawal links keep their original 90-day validity. Invitations create a new 90-day withdrawal link, so sent verification jobs need not retain plaintext tokens. A unique app/email constraint prevents duplicates. Normalization trims whitespace and lowercases without removing dots or plus tags. Confirmation/withdrawal links require an explicit POST confirmation, so email scanners cannot trigger them by fetching a link.

In local development, **Process email queue** stores messages in **Admin → Local outbox** (`/admin/outbox`). No email is sent externally, even if email provider credentials are present. Open a verification link from the outbox to test confirmation. Only administrators can read the outbox. These messages contain development email addresses and tokens; keep `.data/` private.

Withdrawal cancels queued jobs and flags granted Google Play access for manual removal. Messages already in flight may still arrive. Mark **Confirm removed** after removing access in Play Console. Website registration, an invitation, or a provider acceptance does not prove actual Play enrollment or delivery.

Queue processing uses atomic claims, leases, bounded batches, frozen payloads and Gmail SMTP over authenticated TLS. Pre-send failures and explicit SMTP rejections retry with backoff, up to five attempts and the existing 23-hour retry bound. Gmail has no provider idempotency guarantee. A durable attempt marker prevents automatic resending after an ambiguous timeout or worker crash; these jobs fail for operator review. A stable Message-ID helps reconciliation but does not guarantee deduplication. Check Gmail Sent and recipient delivery before manually recovering a failed job.

## Supabase and Vercel deployment

1. Create separate Production and Preview Supabase projects and run migrations `001_portal.sql` through `009_app_media_roles.sql` in filename order. Existing installations apply only unapplied migrations; never rerun `001`. Migrations `007` and `008` harden Storage policies and table grants. Local development applies its database migrations automatically; Storage migrations `003` and `007` are Supabase-only. Optionally run `supabase/seed.sql` to create the three test apps; the seed does not replace existing apps.
2. Copy `.env.example` to `.env.local` if you do not already have local configuration, then fill in the variables described in `VERCEL-DEPLOYMENT.md`. The app switches to Supabase when a Supabase URL is configured. Local mode is disabled on Vercel and in all production builds. If both `.env.local` and `.env` define a variable, `.env.local` takes precedence.
3. Enable email/password signup with email confirmation in Supabase Auth, configure sending and login rate limits, and allow `${SITE_URL}/auth/callback` as a redirect. Add users through normal signup; grant an administrator through trusted SQL using their Auth ID:

```sql
insert into public.admin_users(user_id) values ('AUTH-USER-UUID');
```

4. Set `GMAIL_USER` to your Gmail/Google Workspace address and `GMAIL_APP_PASSWORD` to a 16-character App Password (requires Google 2-Step Verification), independent random `RATE_LIMIT_SECRET` and `CRON_SECRET` values of at least 32 characters, and both Turnstile keys. Set `EMAIL_DELIVERY_ENABLED=true` only for production delivery. Vercel Preview delivery is always blocked. Configure Turnstile for the site domain. Live public submissions fail closed without configured spam protection. The HTTPS site origin must match the actual browser origin. See `VERCEL-DEPLOYMENT.md` for the full environment list and Vercel's build-time validation.
5. Storage migration creates the private `app-images` bucket. Only server-side uploads are permitted. Images are served through `/media/:id`, which checks publication or administrator role before reading storage.
6. Deploy to Vercel with production environment variables. Keep preview projects/credentials isolated from production. Never expose server secret keys through `NEXT_PUBLIC_` variables.
7. For unattended emails, configure `CRON_SECRET` and a protected schedule for `/api/cron/invitations`, using `Authorization: Bearer <CRON_SECRET>`. Choose an interval supported by your Vercel plan and shorter than the 24-hour verification lifetime. No schedule is enabled automatically; the dashboard can also process batches manually.
8. Set `OPERATOR_NAME` and `PRIVACY_CONTACT_EMAIL` to publish the actual operator/contact in the privacy notice. Production signup and tester registration fail closed until these are configured. Review provider/backups retention, sender authentication, monitoring, and restores before launch.

`vercel.json` includes a daily privacy-maintenance cron at 03:00 UTC (11:00 AM Manila). Set `CRON_SECRET` before deploying, then verify Vercel actually runs `/api/cron/maintenance` and alert on failures. Email processing also runs maintenance. Local development runs database/outbox cleanup on startup and hourly. Storage deletion retries run during scheduled maintenance or email processing. No email-delivery schedule is enabled automatically; configure one separately at a plan-supported interval.

Retention: unverified registrations are eligible for deletion after 30 days, other testing records after 365 days, terminal email job metadata after 30 days, local outbox after 7 days, rate-limit counters after 1 day, and audit records after 365 days. Token/message payloads on terminal email jobs are scrubbed immediately. Cleanup happens on the next maintenance run, so periods may be exceeded by the scheduling interval. Records requiring Google Play removal remain until confirmed; the developer must monitor and complete that queue. The registration list permits audited deletion of withdrawn/rejected records only after external access removal is confirmed. Deletion cascades to jobs/token aliases and removes local outbox copies. Review/delete corresponding provider records and backups according to your provider policy; the application cannot enforce an external provider's retention setting.

Private database tables use RLS and deny anonymous/ordinary authenticated access. Every admin entry point verifies identity, trusted role, and production MFA. Administrative app/template/config/image mutations commit their audit event in the same database transaction; an audit failure rolls back the change. CSV snapshot preparation and its audit record are also atomic (the audit represents preparation, not proof the client received a download).

Public registration/auth submissions have origin checks, per-subject limits (10 attempts per 5 minutes), a broader network limit (200 per 5 minutes), input validation, and production Turnstile verification. Local loopback has a larger network allowance to avoid a shared 10-attempt lockout. Vercel uses its trusted client IP header. Other production reverse proxies must **overwrite** a designated header and set `TRUSTED_CLIENT_IP_HEADER` to its name; with no valid trusted address, requests fail closed. Do not configure this to accept arbitrary internet-supplied forwarding headers. Configure edge request/body limits as well.

Responses use fresh script nonces and an enforced CSP; scripts do not permit `unsafe-inline`. Development alone permits `unsafe-eval` for Next.js tooling. Inline styles remain allowed for existing UI styles; fonts and Turnstile have explicit source allowances. Turnstile mounts explicitly and resets consumed tokens after form errors. Production adds HSTS. Browser behavior with real Turnstile and hosted Auth must be verified in staging; these providers are not connected locally.

## Checks

```sh
npm run typecheck
npm test
npm run build
```

Tests execute the SQL lifecycle and role permissions in PGlite, plus validation, CSV protection, and email templates. With the server stopped, run `npm run test:prepare` to provision a temporary test admin offline. Start the server, then `npm run test:smoke` checks signup, hidden admin pages/navigation, forged cookies/role headers, copied action identifiers, private endpoints, app creation, guest registration, verification, templates, CSV, image upload, draft-image privacy, sign-out, and sign-in over HTTP. It creates uniquely named test fixtures. Stop the server before running `npm run test:cleanup` to remove only those fixtures; then restart it. Smoke tests require default localhost port 3000 and no Supabase connection.

Live Supabase, Gmail SMTP, Turnstile, and Vercel integration must still be tested in a staging project. Delivery/bounce webhooks, optional community subscriptions, and feedback forms remain later work.

Additional security checks: `npx tsx scripts/audit-security.ts` checks nonce headers and unauthorized HTTP access while the dev server is running. `tests/security.test.ts` and `tests/security-database.test.ts` cover the audit regressions, including malformed cron headers, MFA age, quota separation, decoded-image validation, preserved registration links, retention, atomic audit rollback, and private RPC permissions.
