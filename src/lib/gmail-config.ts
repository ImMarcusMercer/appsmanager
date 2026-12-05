import { z } from "zod";

export function gmailSettings(env: Record<string, string | undefined>) {
  const user = z.email().parse(env.GMAIL_USER?.trim().toLowerCase());
  const pass = (env.GMAIL_APP_PASSWORD ?? "").replace(/\s/g, "");
  if (!/^[a-zA-Z0-9]{16}$/.test(pass))
    throw new Error("Configure a 16-character Gmail App Password.");
  return {
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user, pass },
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 10000,
    tls: { minVersion: "TLSv1.2" as const, rejectUnauthorized: true },
    disableFileAccess: true,
    disableUrlAccess: true,
  };
}

export function smtpRejected(error: unknown) {
  const code = (error as { responseCode?: unknown } | null)?.responseCode;
  return typeof code === "number" && code >= 400 && code <= 599;
}

export function smtpAttemptExists(providerId: string | null | undefined) {
  return providerId?.startsWith("gmail-attempt:") ?? false;
}
