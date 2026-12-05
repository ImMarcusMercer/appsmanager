import nodemailer, { type SendMailOptions } from "nodemailer";
import { z } from "zod";
import { gmailSettings } from "./gmail-config";

const messageInput = z.object({
  to: z.array(z.email()).length(1),
  subject: z.string().min(1).max(2000),
  text: z.string().min(1).max(100000),
});

export async function sendGmail(
  jobId: string,
  message: Record<string, unknown>,
  settings: ReturnType<typeof gmailSettings>,
  transport: {
    sendMail(
      options: SendMailOptions,
    ): Promise<{ accepted?: unknown[]; messageId: string }>;
  } = nodemailer.createTransport(settings),
) {
  const id = z.uuid().parse(jobId);
  const value = messageInput.parse(message);
  // Explicit fields prevent a stored JSON message from requesting attachments,
  // filesystem reads, remote URL fetches, or a different SMTP envelope/sender.
  const info = await transport.sendMail({
    from: { name: "FIND", address: settings.auth.user },
    to: value.to,
    subject: value.subject,
    text: value.text,
    messageId: `<find-${id}@${settings.auth.user.split("@")[1]}>`,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  if (info.accepted?.length !== 1)
    throw new Error("Gmail acceptance not confirmed.");
  return info.messageId;
}
