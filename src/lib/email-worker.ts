import "server-only";
import { db } from "./supabase";
import { localMode, localDatabase } from "./local-database";
import { defaultTemplates, renderTemplate } from "./email-templates";
import { maintainPrivacy } from "./privacy";
import { emailDeliveryAllowed } from "./deployment-config";
import { gmailSettings, smtpRejected, smtpAttemptExists } from "./gmail-config";
import { sendGmail } from "./gmail";
type Job = {
  id: string;
  registration_id: string;
  kind: "verification" | "invitation";
  idempotency_key: string;
  payload: Record<string, string>;
  status: string;
  attempts: number;
  lease_token: string;
  message: Record<string, unknown> | null;
  provider_message_id: string | null;
};
export async function processEmails() {
  if (!localMode() && !emailDeliveryAllowed(process.env))
    throw new Error("Email delivery is disabled for this environment.");
  await maintainPrivacy();
  const gmail = localMode() ? null : gmailSettings(process.env);
  const client = db();
  const { data, error } = await client.rpc("claim_email_jobs");
  if (error) throw new Error("Unable to claim email jobs.");
  const summary = { sent: 0, failed: 0, cancelled: 0 };
  const batchStarted = Date.now();
  for (const job of data as Job[]) {
    // Lease token prevents a stale worker overwriting a reclaimed or cancelled job.
    const update = (value: Record<string, unknown>) =>
      client
        .from("invitation_jobs")
        .update(value)
        .eq("id", job.id)
        .eq("status", "processing")
        .eq("lease_token", job.lease_token);
    let attempted = smtpAttemptExists(job.provider_message_id);
    try {
      if (attempted) throw new Error("Previous SMTP delivery needs review.");
      // Leave enough time for a bounded SMTP exchange and final database writes.
      if (Date.now() - batchStarted > 100000) {
        await update({
          status: "pending",
          available_at: new Date().toISOString(),
        });
        continue;
      }
      const { data: r, error: registrationError } = await client
        .from("tester_registrations")
        .select("email,status,app_id,verification_expires")
        .eq("id", job.registration_id)
        .single();
      if (registrationError) throw new Error("Database lookup failed");
      const eligible =
        job.kind === "verification"
          ? r.status === "unverified" &&
            Date.parse(r.verification_expires) > Date.now()
          : r.status === "added";
      if (!eligible) {
        await update({ status: "cancelled", payload: {}, message: null });
        summary.cancelled++;
        continue;
      }
      let message = job.message;
      if (!message) {
        const { data: app, error: appError } = await client
          .from("apps")
          .select("name")
          .eq("id", r.app_id)
          .single();
        if (appError) throw new Error("Database lookup failed");
        const withdraw = job.payload.withdrawalUrl;
        if (!withdraw) throw new Error("Missing withdrawal link");
        const { data: custom, error: templateError } = await client
          .from("email_templates")
          .select("subject,body")
          .eq("app_id", r.app_id)
          .eq("kind", job.kind)
          .maybeSingle();
        if (templateError) throw new Error("Template lookup failed");
        const template = custom ?? defaultTemplates[job.kind];
        const values = {
          app_name: app.name,
          email: r.email,
          verification_url: job.payload.verificationUrl ?? "",
          testing_url: job.payload.testingUrl ?? "",
          withdrawal_url: withdraw,
        };
        message = {
          from: gmail ? `FIND <${gmail.auth.user}>` : "FIND <local@find.test>",
          to: [r.email],
          subject: renderTemplate(template.subject, values),
          text: renderTemplate(template.body, values),
        };
        const saved = await update({ message });
        if (saved.error) throw new Error("Unable to snapshot email");
      }
      const { data: current, error: currentError } = await client
        .from("invitation_jobs")
        .select("status,lease_token")
        .eq("id", job.id)
        .single();
      if (currentError) throw new Error("Unable to check email lease");
      if (
        current.status !== "processing" ||
        current.lease_token !== job.lease_token
      ) {
        summary.cancelled++;
        continue;
      }
      let providerId: string;
      if (localMode()) {
        await (
          await localDatabase()
        ).query(
          "insert into local_outbox(job_id,message) values($1,$2) on conflict(job_id) do nothing",
          [job.id, JSON.stringify(message)],
        );
        providerId = `local:${job.id}`;
      } else {
        // Persist before contacting Gmail. A crash/reclaimed lease must not cause
        // another send: SMTP has no provider idempotency guarantee.
        attempted = true;
        const marked = await update({
          provider_message_id: `gmail-attempt:${job.id}`,
        }).select("id");
        if (marked.error) throw new Error("Unable to record SMTP attempt.");
        if (!marked.data?.length) {
          summary.cancelled++;
          continue;
        }
        try {
          providerId = await sendGmail(job.id, message, gmail!);
        } catch (error) {
          if (smtpRejected(error)) {
            const cleared = await update({ provider_message_id: null });
            if (cleared.error)
              throw new Error("Unable to record SMTP rejection.");
            attempted = false;
          }
          throw error;
        }
      }
      const saved = await client.rpc("finish_email_job", {
        p_job: job.id,
        p_lease: job.lease_token,
        p_provider: providerId,
      });
      if (saved.error) throw new Error("Unable to record provider acceptance");
      if (saved.data) summary.sent++;
      else summary.cancelled++;
    } catch (e) {
      const exhausted = attempted || job.attempts >= 5;
      await update({
        status: exhausted ? "failed" : "pending",
        ...(exhausted ? { message: null, payload: {} } : {}),
        last_error: attempted
          ? "Gmail delivery outcome is uncertain. Check Gmail Sent and the recipient before manually retrying."
          : "Email processing failed. Check provider configuration and database connectivity.",
        available_at: new Date(
          Date.now() + Math.min(3600000, 60000 * 2 ** job.attempts),
        ).toISOString(),
      });
      summary.failed++;
    }
  }
  return summary;
}
