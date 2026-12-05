# App Showcase and Beta Testing Portal

> Project concept, feature specification, technical recommendations, and development roadmap for an independent app developer website.

## Table of Contents

1. [Project overview](#1-project-overview)
2. [Objectives](#2-objectives)
3. [Main showcase page](#3-main-showcase-page)
4. [App details page](#4-app-details-page)
5. [Tester registration and invitation workflow](#5-tester-registration-and-invitation-workflow)
6. [Private admin dashboard](#6-private-admin-dashboard)
7. [Automated email invitations](#7-automated-email-invitations)
8. [Recommended technology stack](#8-recommended-technology-stack)
9. [Google Play integration](#9-google-play-integration)
10. [Website structure](#10-website-structure)
11. [Permanent tester community](#11-permanent-tester-community)
12. [Privacy and security](#12-privacy-and-security)
13. [Suggested development roadmap](#13-suggested-development-roadmap)
14. [Long-term vision](#14-long-term-vision)

---

## 1. Project Overview

### Original idea

Create a website where an independent app developer can showcase upcoming and existing mobile apps, share their links, and provide forms for early registration. The website will serve as a central place to recruit testers for apps uploaded to Google Play, instead of contacting potential testers individually through email or other platforms.

The main showcase page lists all available apps. Clicking an app opens a dedicated page containing more details and an email registration form. Once the developer includes a registered user in the Google Play testers list, the website sends that user an email containing the appropriate Google Play testing link.

### Proposed concept

An **App Showcase and Beta Testing Portal** that combines a developer portfolio, application catalog, early-access registration system, tester management dashboard, and automated email invitations.

The developer can share a single website address, and visitors can select the apps they want to explore or test. Over time, the platform can become a permanent community of early adopters and beta testers.

## 2. Objectives

- Showcase upcoming, in-development, and released Android apps.
- Provide dedicated, shareable pages for each app.
- Collect early registrations and beta-testing applications.
- Centralize tester information and reduce repetitive administrative work.
- Make Google Play closed testing recruitment easier.
- Automatically send invitations after testers have been granted access.
- Provide a channel for bug reports, feedback, and development updates.
- Build a reusable community of interested testers.
- Support future applications without having to rebuild the website.

## 3. Main Showcase Page

The public homepage displays all visible apps in a responsive card-based catalog.

### Suggested layout

```text
+------------------------------------------------------+
| Developer Studio                  Home | Apps        |
+------------------------------------------------------+
| Discover. Play. Test.                                |
| Explore our latest apps and get early access.        |
|                                                      |
| +----------------------+ +-------------------------+ |
| | SOS Online           | | Future App              | |
| | App icon / artwork   | | App icon / artwork      | |
| | Recruiting testers  | | Coming soon             | |
| | Multiplayer strategy| | Upcoming mobile app     | |
| | [View app details]   | | [View app details]      | |
| +----------------------+ +-------------------------+ |
|                                                      |
| Built for everyone. Become an early tester.          |
+------------------------------------------------------+
```

SOS Online is an illustrative example; the second app is a placeholder.

### App card content

- App icon or promotional artwork.
- App name and short description.
- Category and platform.
- Current development or release status.
- Link to the app details page.
- Google Play download link when appropriate.

### App statuses

| Status | Description |
| --- | --- |
| Coming Soon | Upcoming app; may accept early registrations. |
| Closed Testing | Recruiting or managing selected beta testers. |
| Open Testing | Public beta testing is available, subject to Google Play eligibility and configuration. |
| Released | Production version is available on Google Play. |
| Testing Closed | New tester registrations are no longer accepted. |

An app's registration availability should be configurable independently, so an app can be listed without accepting new registrations.

## 4. App Details Page

Each app has a dedicated page with a unique, shareable URL, for example `/apps/sos-online`.

### Suggested page content

- App name, icon, category, and status.
- Detailed description and key features.
- Screenshots and optional promotional trailers.
- System requirements and supported devices.
- Version history and development updates.
- Google Play links when appropriate.
- Early-access or beta-testing registration form.
- Tester feedback or bug reporting options.

### Illustrative layout

```text
Home / Apps / SOS Online

[App icon] SOS Online
           Multiplayer | Strategy | Android
           Accepting testers

Experience the classic SOS game with online multiplayer.

[Screenshot] [Screenshot] [Screenshot]

--------------------------------------------------------
Become a beta tester
Register using the Google account you use for Google Play.

Email address: [____________________________]

[ ] I agree to participate in testing and receive
    testing-related emails for this app.

[ ] Notify me about future apps and testing opportunities.
    (Optional)

[ Register for Early Access ]

You will receive an invitation once access is granted.
--------------------------------------------------------
```

### Registration behavior

The form should validate email addresses, prevent duplicate registrations for the same app, display a clear success or error message, and store consent with the registration record. Email verification is recommended to prevent unauthorized sign-ups.

Users should register with the same Google account they intend to use for Google Play testing. A Google account is not necessarily a Gmail address.

Registration on the website does not itself grant access to a closed test.

## 5. Tester Registration and Invitation Workflow

```mermaid
flowchart TD
    A[Visitor opens website] --> B[Selects an app]
    B --> C[Reads app details]
    C --> D[Submits email and consent]
    D --> E[Registration stored in Supabase PostgreSQL]
    E --> F[Developer reviews registration]
    F --> G{Approved?}
    G -- No --> H[Rejected or retained as pending]
    G -- Yes --> I[Export approved emails]
    I --> J[Add testers to Google Play Console]
    J --> K[Confirm testers have been added]
    K --> L[Send invitation email]
    L --> M[Tester opens Google Play testing link]
    M --> N[Tester opts in and installs app]
    N --> O[Tester uses app and provides feedback]
```

### Step-by-step process

1. A visitor opens the developer website.
2. The visitor browses available apps and selects one.
3. The visitor submits their Google account email and testing consent.
4. The website saves the registration in Supabase PostgreSQL, initially as pending.
5. The developer reviews and approves applicants through the admin dashboard.
6. The developer exports approved emails and adds them to the appropriate Google Play closed testing list, either manually or through CSV import.
7. The developer confirms that the selected testers have been added and the testing link is available.
8. The system sends an invitation email containing that app's Google Play testing link.
9. The tester opens the link with the registered Google account, opts in, and installs the app.
10. The tester uses the app and can submit feedback or bug reports.

### Suggested registration statuses

| Status | Meaning |
| --- | --- |
| Pending | Registration submitted; awaiting review. |
| Approved | Accepted by the developer, but access has not been confirmed. |
| Added | Developer has confirmed that the email was added to the testing list. |
| Invited | Invitation email has been sent or accepted by the email provider. |
| Invitation Failed | Email delivery attempt failed; retry may be needed. |
| Rejected | Registration was declined. |
| Withdrawn | Tester withdrew their application or requested removal. |

An `Invited` status does not prove that a tester received the email, opted in, installed the app, or remained enrolled. Do not present these actions as verified unless reliable evidence is available.

## 6. Private Admin Dashboard

The admin dashboard is accessible only to authorized administrators and is the central management system for the website.

### Dashboard overview

Illustrative sample statistics (not actual project data):

| Metric | Example |
| --- | ---: |
| Total apps | 3 |
| Registered testers | 48 |
| Pending approval | 16 |
| Invitations sent | 32 |

### Tester management example

| Tester | App | Status |
| --- | --- | --- |
| tester01@example.com | SOS Online | Pending |
| tester02@example.com | SOS Online | Added |
| tester03@example.com | SOS Online | Invited |
| tester04@example.com | SOS Online | Invited |

Suggested actions: **Approve**, **Reject**, **Export CSV**, **Mark as Added**, **Send Invitations**, and **Retry Failed Invitations**.

### Manage apps

- Create, edit, archive, or remove apps.
- Upload icons, screenshots, and promotional assets.
- Configure descriptions, categories, and app status.
- Set the Google Play package name, testing link, and production store link.
- Enable or disable registrations for each app.
- Publish development updates and release announcements.

### Manage testers

- View registrations by app.
- Search, filter, and sort records by status.
- Approve or reject applicants individually or in bulk.
- Export selected email addresses as CSV for Google Play Console.
- Confirm when applicants have been added to the external testers list.
- Send individual or bulk invitation emails.
- Track invitation attempts, errors, and delivery information where available.
- Process withdrawals and data deletion requests.

### Feedback and analytics

- Collect bug reports and tester suggestions.
- Filter feedback by app, version, or status.
- Display registration counts and invitation statistics.
- Monitor email delivery failures.
- Keep a history of administrative actions.

## 7. Automated Email Invitations

Invitations should only be triggered after the developer confirms that testers have been added to the correct Google Play testing list. This avoids sending links before recipients have access.

### Example invitation email

**Subject:** You're invited! Join the SOS Online Beta Test

Hello!

Thank you for registering for early access to SOS Online.

We're excited to inform you that you've been approved to participate in our closed beta testing program.

**How to get started:**

1. Sign in using the Google account you registered with.
2. Open the Google Play testing link below.
3. Join the testing program.
4. Download and install the app.
5. Explore the game and share your feedback with us.

**Join Beta Testing:**

`https://play.google.com/apps/testing/YOUR_PACKAGE_NAME`

Please remain enrolled in the testing program for at least 14 days if requested for this test, and actively try out the app.

Thank you for helping us improve SOS Online!

### Other email types

- Registration confirmation and email verification.
- Beta testing invitations.
- Testing reminders.
- Feedback requests.
- App release announcements.
- Future app or beta-testing opportunities for subscribers who explicitly opted in.

### Email automation considerations

- Personalize messages using the app name and correct testing link.
- Send each tester a separate message rather than exposing other testers' addresses.
- Prevent accidental duplicate sends using an idempotent invitation process.
- Record email send attempts, timestamps, and provider responses.
- Allow safe retries after failures.
- Use a verified sending domain and configure SPF, DKIM, and DMARC as appropriate.
- Provide an unsubscribe mechanism for optional announcements.

## 8. Recommended Technology Stack

The website will use **Supabase as its backend and Vercel as its deployment platform**. Next.js with TypeScript is the recommended frontend and server-side application framework, although the framework and email provider are proposed defaults rather than finalized choices.

| Technology | Purpose |
| --- | --- |
| Next.js (App Router) | Public website, admin dashboard, and server-side route handlers. |
| TypeScript | Type-safe application logic and data access. |
| Tailwind CSS | Responsive and consistent UI styling. |
| Vercel | Website hosting, HTTPS, deployment previews, and server-side functions. |
| Supabase PostgreSQL | Relational database for apps, tester registrations, feedback, and invitation history. |
| Supabase Auth | Secure administrator login and session management. |
| Supabase Storage | Store app icons, screenshots, and promotional assets. |
| Supabase Row Level Security (RLS) | Enforce database and storage access policies. |
| Resend (recommended) or Brevo | Transactional email delivery. |
| CAPTCHA / Turnstile and server-side rate limiting | Protect public forms against spam and automated abuse. |
| GitHub | Version control and optional automatic deployments to Vercel. |

The initial implementation will use Next.js server-side route handlers running on Vercel for registrations, administrative actions, and email sending. Supabase Edge Functions are an optional alternative for future backend tasks; they are not required for the MVP. Review current hosting, database, storage, email, and function usage limits and plan eligibility before production deployment.

### Conceptual architecture

```mermaid
flowchart LR
    V[Public visitors] --> W[Next.js website on Vercel]
    A[Administrator] --> D[Private admin dashboard on Vercel]
    D --> AUTH[Supabase Auth]
    W --> F[Next.js server-side route handlers]
    D --> F
    F --> DB[(Supabase PostgreSQL)]
    W --> S[Supabase Storage - public app assets]
    D --> F
    F --> S
    F --> E[Transactional email provider]
    E --> T[Registered tester inbox]
    A --> P[Google Play Console]
    T --> P
```

Public visitors can browse apps and register without creating an account. Administrators sign in through Supabase Auth. Server-side handlers validate inputs, check administrator authorization, and perform privileged operations. Row Level Security remains necessary for database tables and storage objects exposed through Supabase APIs.

### Proposed Supabase database structure

| Table | Purpose and suggested fields |
| --- | --- |
| `apps` | ID, unique slug, name, descriptions, category, status, published flag, registration enabled, package name, public store URL, timestamps. |
| `app_testing_config` | App ID, private closed testing URL, testing track, configuration timestamps. Admin/server access only. |
| `app_assets` | App ID, storage path, asset type, alt text, display order. |
| `tester_registrations` | App ID, original and normalized email, consent version and timestamp, registration status, approval date, added-to-Play date, invitation date. |
| `invitation_jobs` | Registration ID, invitation type, idempotency key, job status, attempt count, retry time, provider message ID, last error. |
| `email_events` | Invitation job ID, provider event ID, event type, timestamp. |
| `admin_users` | Supabase Auth user ID and administrative role. Only trusted server-side provisioning may grant roles. |
| `community_subscribers` | Email, consent version, opt-in date, subscription status, unsubscribe date. |
| `feedback` | App ID, optional registration reference, feedback type, message, version, review status, timestamp. |
| `development_updates` | App ID (optional), title, content, published flag, publication date. |
| `audit_logs` | Administrator ID, action, target record, timestamp, non-sensitive metadata. |

Use UUID primary keys, foreign keys, appropriate indexes, status constraints, and timezone-aware timestamps. Enforce a unique database constraint on `(app_id, normalized_email)` for registration deduplication (or include testing track if separate tracks are supported later). Enforce unique invitation idempotency keys and provider event IDs. Keep private testing configuration and tester data separate from publicly readable app metadata.

### Authentication and access control

- Public visitors may read only published app metadata and published updates; public storage should contain only intentionally public promotional assets.
- Registration and feedback submissions go through validated server-side endpoints, with rate limiting and spam protection. Do not grant unrestricted anonymous access to private tables.
- Create administrator accounts through a controlled process; public sign-up must never confer admin privileges.
- Verify the authenticated user's identity and administrative role on every privileged server-side operation. Protect admin pages and API endpoints, not just the UI.
- Enable RLS on exposed tables and define explicit policies for authorized reads and writes. Test with anonymous, ordinary authenticated, and administrator sessions.
- Use a Supabase publishable key (or legacy anon key) for browser-safe access governed by RLS. Keep the Supabase secret key (or legacy service-role key) strictly server-side because privileged keys can bypass RLS.
- Restrict storage uploads and deletions to authorized administrators; validate file type and size.

### Invitation automation on Vercel

After the administrator confirms that a tester was added in Google Play Console, the backend updates the registration and creates an invitation job in the same database transaction. The job records the intended recipient and app reference without making the closed testing link public.

A server-side worker or protected route processes pending jobs using the transactional email provider. For small batches, the dashboard can initiate processing; for larger batches and retries, use a durable database-backed queue with a protected scheduled processor (for example, Vercel Cron where the selected plan permits the required schedule). Do not depend on unfinished work continuing after a serverless response. Use atomic job claiming, bounded batches, provider idempotency where supported, retry limits, and recovery for abandoned jobs. Record provider acceptance separately from delivery, bounces, and failures; verify webhook signatures before updating delivery records.

### Environment variables

Example configuration for the Next.js application (use actual values only in local environment files and Vercel project settings):

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=
RESEND_API_KEY=
EMAIL_FROM=
NEXT_PUBLIC_SITE_URL=
CRON_SECRET=
EMAIL_WEBHOOK_SECRET=
```

`CRON_SECRET` is required only if a scheduled processor is configured. `EMAIL_WEBHOOK_SECRET` should be configured if processing signed email webhooks. If the project uses legacy Supabase keys, adapt the variable names accordingly. Only intentionally public values may have the `NEXT_PUBLIC_` prefix. Never commit credentials to Git or expose secret keys in the browser, public API responses, or logs.

### Deployment plan: Supabase + Vercel

1. Create a Supabase project and select an appropriate database region.
2. Create version-controlled SQL migrations for the database schema, constraints, indexes, and RLS policies.
3. Configure Supabase Auth, administrator access, storage buckets, and permitted authentication redirect URLs.
4. Build the Next.js application and push the repository to GitHub.
5. Import the repository into Vercel and configure environment variables for the appropriate environments.
6. Configure the transactional email provider, verified sender domain, and optional signed webhooks and scheduled job processor.
7. Deploy the website on Vercel, connect a custom domain if available, and update the production site URL and authentication redirect settings.
8. Keep preview and development environments isolated from production tester data and real invitation delivery.
9. Test public browsing, registration deduplication, RLS policies, admin authentication, CSV export, Google Play confirmation, invitation sending, and failure recovery before launch.
10. Configure monitoring, backups, and budget/usage alerts as supported by the chosen service plans.

### Implementation references

- [Supabase documentation](https://supabase.com/docs)
- [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Vercel documentation](https://vercel.com/docs)
- [Next.js documentation](https://nextjs.org/docs)
- [Resend documentation](https://resend.com/docs)

These links are starting points for implementation; service limits, pricing, and version-specific setup instructions should be checked before launch.

## 9. Google Play Integration

### Important distinction

The website manages tester recruitment and communications. Google Play controls actual testing access, opt-in, installation, and production access requirements.

As discussed, the Google Play Developer API does not provide a direct method for managing individual tester email lists in the same way as the Play Console interface. Google Groups membership integration is a possible alternative when the group type, account permissions, and API access support it.

### Integration options

| Feature | Semi-automated approach | Advanced automation |
| --- | --- | --- |
| Website registration | Automatic | Automatic |
| Store tester emails | Automatic | Automatic |
| Grant testing access | Developer imports emails into Play Console | Potential Google Groups membership integration |
| Send invitations | Automatic after developer confirmation | Automatic after reliable membership confirmation |
| Complexity | Lower | Higher |
| Recommendation | Initial implementation | Future enhancement after feasibility review |

### Recommended initial approach

1. Approve tester registrations in the dashboard.
2. Export the approved emails for a particular app or testing track.
3. Import or add the emails in Google Play Console.
4. Save and confirm the applicable closed testing configuration.
5. Mark the selected tester records as Added in the website.
6. Send invitations automatically or with a bulk Send Invitations action.

Do not assume repeated CSV uploads append rather than replace existing entries. Confirm the current behavior in Play Console before importing and preserve previously approved testers as needed.

### Google Play closed testing requirement

The original discussion identified a Google Play production-access requirement for personal developer accounts created after November 13, 2023: at least 12 testers must remain opted into a closed test continuously for at least 14 days before applying for production access.

This is an account-specific policy, not a requirement applicable to every app or account. Registering on the developer website, adding an email to the testers list, or sending an invitation does not count as a tester opting in. The tester must actually join the Google Play test.

Google Play policies and API capabilities may change. Verify the current requirements and available integration methods before implementation:

- [App testing requirements for new personal developer accounts](https://support.google.com/googleplay/android-developer/answer/14151465)
- [Set up an open, closed, or internal test](https://support.google.com/googleplay/android-developer/answer/9845334)
- [Google Play Developer API: Edits.testers](https://developers.google.com/android-publisher/api-ref/rest/v3/edits.testers)
- [Google Workspace Admin SDK: Directory API](https://developers.google.com/workspace/admin/directory/v1/guides/manage-group-members)

These reference links are provided for implementation-time verification; the policy and API details have not been independently rechecked while compiling this document.

## 10. Website Structure

```text
Developer Website (Public)
|
|-- Home
|-- All Apps
|   |-- App Details
|   |-- Beta Registration
|   +-- Submit Feedback
|-- Development Updates
|-- Join Tester Community
|-- About the Developer
|-- Contact
+-- Privacy Policy

Private Admin Portal
|
|-- Admin Login
|-- Dashboard
|-- Manage Apps
|-- Manage Testers
|-- Email Management
|-- Feedback Management
|-- Analytics
+-- Settings
```

### Example routes

| Route | Purpose |
| --- | --- |
| `/` | Homepage and featured apps. |
| `/apps` | Full app catalog. |
| `/apps/:slug` | Dedicated app details and registration. |
| `/apps/:slug/feedback` | Feedback submission. |
| `/updates` | Development news and announcements. |
| `/community` | Optional tester community subscription. |
| `/about` | Developer or studio information. |
| `/contact` | Contact information or form. |
| `/privacy` | Privacy notice. |
| `/admin/login` | Secure administrator sign-in. |
| `/admin` | Dashboard overview. |
| `/admin/apps` | App management. |
| `/admin/testers` | Tester management. |
| `/admin/emails` | Invitation and email management. |
| `/admin/feedback` | Feedback management. |
| `/admin/analytics` | Analytics and reporting. |
| `/admin/settings` | Website configuration. |

## 11. Permanent Tester Community

Instead of recruiting a new audience every time an app is developed, the website can maintain an opt-in community of early adopters.

### Example registration choices

- [ ] Register me as a tester for this app and send me testing-related emails.
- [ ] Notify me about future apps and beta-testing opportunities (optional).

The second option should be unchecked by default and treated as a separate subscription choice.

Benefits include faster recruitment for future apps, less repetitive outreach, ongoing tester relationships, a channel for product announcements, and access to feedback from returning testers.

Community membership should not automatically enroll a user in every future closed test. Users should choose which apps to test unless they have given appropriate, specific permission for another enrollment process.

## 12. Privacy and Security

Because the website collects email addresses, privacy and security must be considered from the beginning.

- Publish a clear privacy notice explaining what data is collected, why it is collected, and how long it is retained.
- Explain that approved emails may be added to Google Play testing lists.
- Collect only necessary information and record relevant consent.
- Keep tester emails private and inaccessible to other public users.
- Require authenticated, authorized administrator access; enforce permissions on the backend.
- Protect registration forms from spam and automated abuse with validation, rate limits, and suitable abuse controls.
- Store email API credentials in server-side secrets, never in frontend code.
- Use Supabase RLS policies, restrictive Storage access policies, server-side authorization, and HTTPS.
- Provide withdrawal, unsubscribe, and data deletion mechanisms as appropriate.
- Retain only necessary tester information and review applicable privacy obligations.
- Avoid logging full email addresses or other personal data unnecessarily.

## 13. Suggested Development Roadmap

The following phases are proposed implementation priorities, rather than finalized requirements or features already built.

### Phase 1 — Minimum Viable Product (MVP)

- [ ] Set up the Supabase project, SQL migrations, RLS policies, Git repository, and Vercel hosting.
- [ ] Create responsive public homepage and app catalog.
- [ ] Build dedicated app details pages.
- [ ] Implement email registration and validation.
- [ ] Store tester registrations securely in Supabase PostgreSQL with a database-level uniqueness constraint.
- [ ] Create Supabase Auth administrator authentication, server-side role checks, and the dashboard.
- [ ] Implement app creation and editing.
- [ ] Add tester review and approval functionality.
- [ ] Implement CSV export for Google Play Console.
- [ ] Add confirmation that testers were added to Play Console.
- [ ] Integrate transactional email and durable invitation jobs with safe retries.
- [ ] Publish privacy notice, test RLS and server-side authorization, and deploy the MVP on Vercel.

### Phase 2 — Feedback and Community

- [ ] Add feedback and bug reporting forms.
- [ ] Add optional community subscription.
- [ ] Implement registration confirmation and testing reminders.
- [ ] Add unsubscribe and withdrawal handling.
- [ ] Add development updates and release announcements.
- [ ] Improve analytics and invitation delivery reporting.

### Phase 3 — Advanced Features

- [ ] Evaluate Google Groups integration for more automated tester access.
- [ ] Consider optional tester accounts and registration history.
- [ ] Add advanced app and tester management filters.
- [ ] Expand email templates and scheduling.
- [ ] Improve analytics and operational monitoring.
- [ ] Support additional applications and testing tracks as needed.

## 14. Long-Term Vision

The website should become the developer's official independent developer hub, not merely a registration form.

It can serve as a:

- Developer portfolio.
- App showcase and distribution-link catalog.
- Beta testing recruitment platform.
- Tester community.
- App support center.
- Development blog.
- Marketing and product announcement platform.

Whenever a new app is developed, the developer can add it through the admin dashboard, upload its promotional information, configure the Google Play testing link, and enable registrations. The same website can support one app or many apps without requiring separate recruitment systems.

### Final recommendation

Start with the semi-automated approach using Supabase, a Next.js website deployed on Vercel, and a transactional email provider. Keep Google Play tester-list management manual through CSV import for the first version, while automating registration, approval records, and invitation delivery through the website.

Prioritize a reliable, secure end-to-end workflow before adding community features and advanced automation. The core goal is to reduce repetitive tester recruitment work while maintaining control over who receives access to each app.

---

*Compiled from the project discussion. Illustrative app names, dashboard metrics, layouts, route names, status models, and roadmap items are examples or proposed defaults. Supabase and Vercel are the selected backend and deployment platforms. Next.js, TypeScript, Tailwind CSS, GitHub, and Resend are recommended implementation choices. The developer studio name, domain, final email provider, visual design, service plans, and environment configuration have not yet been finalized.*
