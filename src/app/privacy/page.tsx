import { z } from "zod";
export const metadata = { title: "Privacy notice" };
export default function Privacy() {
  const operator = process.env.OPERATOR_NAME || "FIND";
  const contact = z.email().safeParse(process.env.PRIVACY_CONTACT_EMAIL);
  return (
    <section className="page-wrap prose">
      <h1>Privacy</h1>
      {!contact.success && (
        <p className="notice">
          This local development notice needs the operator’s contact details
          before live registrations open.
        </p>
      )}
      <p>
        {operator} uses your email address, chosen app, consent, verification,
        and registration records to manage testing and send testing emails.
        Registering for an app does not subscribe you to marketing.
      </p>
      <h2>Service providers</h2>
      <p>
        In the hosted service, Supabase stores account and testing data, Vercel
        hosts the site, Google Gmail delivers email, and Cloudflare Turnstile
        helps prevent abuse. Approved tester emails may be added to Google Play
        testing lists. Local development stores data on this computer and keeps
        emails in a private outbox.
      </p>
      <h2>Retention</h2>
      <p>
        Unverified registrations become eligible for removal after 30 days.
        Other testing records become eligible after 365 days and are removed at
        the next maintenance run. If Google Play access still requires removal,
        the minimum registration record is kept until the developer confirms
        removal. Inactive testing is closed after 365 days.
      </p>
      <p>
        Verification links expire after 24 hours. Withdrawal links expire after
        90 days. Sent, cancelled, and failed email jobs immediately lose their
        message content and token links; job metadata is retained for up to 30
        days. The local development outbox retains messages for up to 7 days.
        Administrative audit records are retained for up to 365 days. These
        periods are enforced when scheduled maintenance runs.
      </p>
      <h2>Your choices</h2>
      <p>
        You can withdraw using the link in your registration or invitation
        email. Withdrawal cancels queued messages and requests manual removal of
        any Google Play testing access. It does not automatically delete all
        records. Request access, correction, deletion, or help with an expired
        link using the contact below.
      </p>
      {contact.success ? (
        <p>
          Privacy contact: <a href={`mailto:${contact.data}`}>{contact.data}</a>
          .
        </p>
      ) : (
        <p>
          The privacy contact will be published before production registration
          opens.
        </p>
      )}
      <p>
        Hashed network identifiers and short-lived rate-limit counters protect
        forms. Account passwords are managed by Supabase Auth in production.
        Email-provider logs and database backups follow the operator’s
        configured provider retention; deleting a live record may not
        immediately remove backup copies.
      </p>
    </section>
  );
}
