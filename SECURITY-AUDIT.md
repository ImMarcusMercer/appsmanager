# FIND security audit

This is the historical December 3 review. See [DEPLOYMENT-SECURITY-REPORT.md](DEPLOYMENT-SECURITY-REPORT.md) for the December 5 deployment review and additional patches.

Date: December 3, 2026 (Asia/Manila).

## Patch status — December 3, 2026

The findings below describe the pre-patch system. Code remediation has now been implemented for all nine findings:

| Finding | Implemented remediation |
| --- | --- |
| FIND-01 | Dev binds to loopback; local mode is disabled in production, with no `FIND_LOCAL` escape hatch. |
| FIND-02 | Public resubmissions preserve valid verification links; withdrawal hashes/aliases retain independent bounded validity. |
| FIND-03 | Independent short-lived subject quotas and broader network quotas; non-Vercel production fails closed without a configured trusted address adapter. |
| FIND-04 | Supabase admin setup/challenge UI; central guards require verified AAL2 and MFA within 15 minutes, including draft media. Localhost development is explicitly exempt. |
| FIND-05 | Transactional audited mutation/export RPCs; image events are covered; deletion uses durable storage cleanup. |
| FIND-06 | Terminal-job content scrubbing, 90-day withdrawal tokens, retention maintenance, daily Vercel cron, local startup/hourly cleanup, and audited registration deletion. Provider/backup retention remains an operator configuration. |
| FIND-07 | Full image decoding/re-encoding, metadata removal, dimension/output/processing limits. |
| FIND-08 | Enforced per-request nonce CSP with explicit Turnstile/fonts support; production HSTS. Inline styles are still permitted; scripts are nonce-protected. |
| FIND-09 | Byte-length comparison before constant-time comparison, with malformed-header regression tests. |

Deploy `004_security.sql` and `005_privacy_delete.sql` before the patched production application. Configure Supabase TOTP, trusted proxy handling, privacy operator/contact, and the cron secret; verify hosted execution. These cloud settings cannot be applied or independently verified from the current unconnected workspace. See README.md for rollout and retention details. The original findings and assessment below are retained as the historical audit record, not a description of remaining code vulnerabilities.

Patch verification: all 13 unit/database/security tests passed, TypeScript passed, and the production build passed. The local authenticated HTTP smoke checks passed for member/admin boundaries, copied action denial, creation, template delivery, verification, CSV, decoded images, draft-media protection, withdrawal, data deletion, and session revocation. Read-only HTTP security checks passed for fresh CSP nonces, forged sessions, private endpoints, and malformed cron headers. All 25 script tags observed on the tested development homepage carried the matching request nonce. Runtime listener inspection confirmed `127.0.0.1:3000`. Production dependency audit reported zero known advisories. Test fixtures were removed after checking. Actual hosted Supabase MFA/Turnstile/browser behavior and provider-side retention still require staging validation; local tests do not establish those cloud settings.

## Assessment

The reviewed code has meaningful access controls, but should not yet be treated as production-ready. This audit identified **1 conditionally high-risk configuration, 5 medium findings, and 3 low findings**. No critical vulnerability or administrative authorization bypass was demonstrated in the checks performed. This is a scoped source/local-runtime review, not a certification or a completed assessment of hosted services.

Application behavior was not changed during this audit. Added `scripts/audit-security.ts` to preserve isolated reproductions and read-only HTTP checks. The database proofs run in a disposable in-memory PostgreSQL instance; they do not read or alter real tester registrations. No external emails were sent.

The application was not running when runtime checks began. A temporary development server was started for the audit and stopped afterward.

## Scope and evidence

Reviewed all application entry points, server actions, authentication/session helpers, role checks, public catalog, app detail and registration pages, image storage/serving, CSV exports, email templates/worker, SQL migrations, development/admin scripts, security headers, environment examples, and existing tests.

Executed:

- `npm audit --json`: zero known reported advisories across the resolved dependency tree at audit time. This does not establish that dependencies are vulnerability-free.
- `npm test`: all seven existing tests passed, including private-table permissions, registration lifecycle, queue leases/cancellation, role revocation, CSV validation, and email templates.
- `npm run typecheck`: passed.
- `npx tsx scripts/audit-security.ts`: isolated proofs and HTTP checks passed, reproducing the behaviors described below.
- Read-only anonymous/forged-session requests: `/admin`, `/admin/login`, `/admin/apps/new`, `/admin/outbox`, `/api/admin/export`, and removed `/api/local/promote` returned 404. Unauthorized POST `/api/admin/process` returned 404.
- Listener inspection: port 3000 bound to `::` (all IPv6 interfaces; OS dual-stack behavior determines IPv4 reachability). The dev server also printed a LAN URL. Remote-device reachability and Windows firewall policy were not tested.
- Targeted source-tree secret-pattern scan, excluding dependencies/build output/private `.data`: no matches for the tested private-key/AWS/live-secret patterns. Only `.env.example` was present; this is not an exhaustive secret scan or a review of repository history.
- Local response inspection: no CSP or HSTS header on the tested home response. HSTS absence on local HTTP alone is not classified as a vulnerability; deployment HTTPS/header policy needs separate verification.

Not performed: destructive/load testing, real-provider email sends, production Supabase API/Storage/Auth tests, external penetration testing, Windows ACL/firewall validation, cloud IAM/backups/logging/billing inspection, or a new authenticated HTTP fixture run. Existing authenticated smoke-test code was reviewed; the current audit's HTTP tests used no real accounts. No Supabase credentials or hosted project configuration were available.

## Findings

### FIND-01 — High if reachable by untrusted devices: development server exposed beyond loopback

**References:** `package.json:6`, `src/lib/local-auth.ts:25`, `src/lib/local-database.ts:5`.

`npm run dev` invokes `next dev` without a hostname restriction. Runtime inspection confirmed an all-interface listener. Local authentication uses HTTP cookies with `secure: false`, and local mode omits production Turnstile requirements. Development responses can include internal stack traces and source paths. The combination is unsuitable for access from untrusted networks. This is a configuration risk; network-level interception or remote code execution was not demonstrated.

**Remediation:** bind development to `127.0.0.1` (e.g. `next dev --hostname 127.0.0.1`) and make intentional LAN testing a separate explicit command. Use production builds over HTTPS for shared environments. Never expose the local database backend as a public service; restrict or remove the production `FIND_LOCAL=true` escape hatch for deployed environments.

**Reference:** [Next.js CLI hostname behavior](https://nextjs.org/docs/app/api-reference/cli/next).

### FIND-02 — Medium: unauthenticated re-registration invalidates a tester's existing links

**References:** `src/app/actions.ts:34`, `supabase/migrations/001_portal.sql:71` and `:73`.

Once the five-minute cooldown passes, anyone who knows an unverified tester's app/email pair can submit it again. The SQL replaces both verification and withdrawal hashes before proving mailbox ownership. The previously delivered verification and withdrawal links then fail. The in-memory reproduction confirmed both return false after replacement. CAPTCHA and IP limits constrain attempts but do not bind them to the mailbox owner.

**Impact:** targeted registration disruption, unsolicited replacement emails, and loss of the withdrawal link from an earlier message. This does not grant the attacker mailbox access or administrator privileges.

**Remediation:** keep existing valid links usable until expiration/consumption, preserve withdrawal capabilities across resends, and rate-limit resends by app/email as well as trusted client identity. Consider a separate resend workflow that does not revoke existing tokens.

### FIND-03 — Medium: rate limits can deny service to unrelated users

**Reference:** `src/lib/security.ts:25` and `supabase/migrations/001_portal.sql:56`.

Outside Vercel every client is mapped to the literal `local`, producing one global 10-attempt/hour allowance per action scope. Ten sign-in requests consume the allowance for every other sign-in on that instance, regardless of target account. On Vercel the limit is still IP-only; users behind the same NAT share it, while distributed attackers receive separate allowances. The isolated test confirmed shared-key exhaustion. The non-Vercel behavior is explicit local simplification but unsafe if reused in a shared deployment.

**Remediation:** use a deployment-specific trusted client-address adapter, separate account/email/app and client quotas, shorter backoff windows, and edge request limits. Do not replace this with an arbitrary client-supplied forwarding header.

### FIND-04 — Medium: privileged access does not require MFA or recent authentication

**References:** `src/lib/supabase.ts:50`, `src/app/actions.ts:87`.

Administrator authorization checks a valid authenticated user and `admin_users` membership. It does not require a second factor or recent authentication for exports, testing configuration, or email-template changes. There is no MFA enrollment/challenge UI. Consequently a compromised password/session can reach all administrative capabilities. This is a missing defense, not a demonstrated password bypass.

**Remediation:** implement Supabase MFA and enforce verified AAL2 in the central server-side admin guard. Apply step-up/recent-auth requirements to sensitive exports and role provisioning. Database-only AAL checks would not protect these service-role-backed actions by themselves.

**Reference:** [Supabase MFA enforcement](https://supabase.com/docs/guides/auth/auth-mfa).

### FIND-05 — Medium: audit trail is incomplete and can silently fail

**References:** `src/app/actions.ts:223`, `:262`, `:271`, `:296`, `:326`; `src/app/api/admin/export/route.ts:47`.

Several admin operations write audit logs in a separate request and ignore the result. A successful app/template/configuration change or export can therefore have no corresponding audit entry when the log write fails. Image additions/removals have no audit insert at all. SQL tester transitions do log atomically; that stronger behavior does not extend to the other operations.

**Remediation:** make administrative mutations and audit inserts transactional through trusted RPCs; record image changes and export attempts/results. Monitor log-write failures and avoid treating an ignored audit response as successful logging.

### FIND-06 — Medium: sensitive job data and bearer capabilities lack an enforced retention lifecycle

**References:** `supabase/migrations/001_portal.sql:139`, `src/lib/email-worker.ts:130`, `src/lib/local-database.ts:17`, `src/app/privacy/page.tsx`.

Sent verification jobs retain the plaintext withdrawal URL indefinitely for later invitation generation. Final email failures may retain the frozen message and token-bearing payload, and the local outbox keeps complete messages without expiration. Withdrawal hashes have no lifetime constraint. Private-table grants protect these records from ordinary users, but a database/backup leak can expose bearer withdrawal capabilities and email content. The privacy notice is still a draft and no retention/deletion job is implemented.

**Remediation:** define and enforce retention for registration records, outbox, jobs, provider logs, and backups. Keep actionable tokens only as long as needed; consider encrypted short-lived delivery payloads and new withdrawal tokens at invitation time, while preserving valid user withdrawal options. Clarify that withdrawal is not deletion and provide an operational deletion procedure.

### FIND-07 — Low: uploaded images are signature-checked rather than decoded

**Reference:** `src/lib/images.ts:7`.

An eight-byte PNG signature satisfies the current predicate even with no valid image data. Size limits and admin-only upload authorization substantially reduce exposure. No browser script execution or public upload bypass was demonstrated.

**Remediation:** decode and re-encode accepted images, limit pixel dimensions and processing resources, and discard unnecessary metadata. Keep the existing size limit, strict output MIME types, random paths, and `nosniff` header.

### FIND-08 — Low: no Content Security Policy is configured

**Reference:** `next.config.ts:6`.

The application sends `nosniff`, frame protection, and referrer policy, but no CSP. React escapes the reviewed text output, no `dangerouslySetInnerHTML` use was found, and no XSS exploit was established. CSP would reduce the consequences of future injection or third-party script compromise.

**Remediation:** develop a nonce-based CSP with the necessary Next.js, Turnstile, and font allowances; trial it in report-only mode first. Verify production HTTPS and HSTS at the actual edge separately.

### FIND-09 — Low: cron authentication compares character lengths before a byte comparison

**Reference:** `src/app/api/cron/invitations/route.ts:11`.

The handler compares JavaScript string lengths, then calls `timingSafeEqual` on UTF-8 buffers. Equal character counts can have unequal byte counts; the primitive throws `ERR_CRYPTO_TIMING_SAFE_EQUAL_LENGTH`. An unauthenticated malformed non-ASCII header of the matching character length can therefore cause a 500 when `CRON_SECRET` is configured, instead of a normal authentication rejection. The byte-length failure was reproduced using the same comparison pattern; a live configured cron secret was not available. Authentication is not bypassed.

**Remediation:** construct both buffers first, compare `Buffer.length`, then use `timingSafeEqual`. Add malformed-header tests and return a generic unauthorized response.

## Controls that held in reviewed checks

- Admin membership comes from the trusted database, not browser role fields or Auth user metadata. Guards fail closed on missing/failed identity and role lookup.
- Admin pages check access before private queries; the admin layout also checks. Admin server actions and APIs independently authenticate. Draft media uses publication/role checks.
- Public signup does not grant roles. The previous HTTP role-grant endpoint is removed; local provisioning is offline.
- Private-table RLS/grants and privileged RPC restrictions blocked anonymous access in the isolated database tests. These checks do not substitute for validating the actual deployed grants and policies.
- SQL input values are parameterized; local query identifiers are restricted. Public text is rendered through escaped React output; email templates produce plain text.
- Verification/withdrawal tokens use random values and hashed registration lookup fields. GET requests display a confirmation form rather than mutating registration state.
- Local session tokens are random, stored hashed, expire server-side, rotate on sign-in, and are deleted on logout. Passwords use salted scrypt.
- Invitation jobs use leases, transaction-backed access confirmation, retry limits, frozen messages, and provider idempotency. Final eligibility checks reduce but cannot eliminate withdrawal-versus-in-flight-send races.
- CSV outputs address formula prefixes; uploaded files use bounded byte size, randomized names, limited content types, and path validation.

## Recommended fix order

1. Restrict development networking and keep local mode off public/shared deployments.
2. Repair resend-token handling and shared rate-limit behavior.
3. Require MFA for privileged access; make audit logging atomic and complete.
4. Establish token/message retention and deletion; replace the draft privacy notice.
5. Add decoded-image validation, CSP, and the cron comparison fix.
6. Repeat authenticated security tests against staging Supabase/Auth/Storage and the actual Vercel deployment before production use.

Production verification must also inspect: enabled Auth signup/confirmation settings, MFA/session policies, trusted forwarding headers, actual table/function privileges, private-bucket policies (including pre-existing policies), secrets/rotation, email sending-domain authentication and provider suppression behavior, HTTPS, backups/restores, and alerting. These remain unverified, rather than assumed secure.
