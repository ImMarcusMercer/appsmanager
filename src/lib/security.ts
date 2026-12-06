import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { db } from "./supabase";
import { localMode } from "./local-database";
import { clientAddress, limitKeys } from "./security-policy";
import { z } from "zod";
import { publicOrigin } from "./deployment-config";
import { verifyTurnstile, type TurnstileAction } from "./turnstile";
export const token = () => randomBytes(32).toString("hex");
export const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export class SubmissionSecurityError extends Error {}
export function siteUrl() {
  const url =
    process.env.NEXT_PUBLIC_SITE_URL ??
    (localMode() ? "http://localhost:3000" : undefined);
  return publicOrigin(url, localMode());
}
export async function guardSubmission(
  captcha?: string,
  scope: TurnstileAction = "registration",
  subject = "",
) {
  const reject = (reason: string, message: string): never => {
    console.warn("submission_security_rejected", { scope, reason });
    throw new SubmissionSecurityError(message);
  };
  const h = await headers();
  if (h.get("origin") !== siteUrl())
    reject(
      "origin_mismatch",
      "Please open the main website address and try again.",
    );
  if (
    !localMode() &&
    process.env.NODE_ENV === "production" &&
    ["signup", "registration"].includes(scope) &&
    (!process.env.OPERATOR_NAME?.trim() ||
      !z.email().safeParse(process.env.PRIVACY_CONTACT_EMAIL).success)
  )
    reject("operator_configuration_missing", "Registration is not open yet.");
  if (!process.env.RATE_LIMIT_SECRET && !localMode())
    reject("rate_secret_missing", "Submission protection is not configured.");
  let ip: string;
  try {
    ip = clientAddress(
      h,
      Boolean(process.env.VERCEL),
      localMode(),
      process.env.TRUSTED_CLIENT_IP_HEADER,
    );
  } catch {
    return reject(
      "trusted_client_ip_unavailable",
      "Submission protection is temporarily unavailable. Please try again later.",
    );
  }
  for (const quota of limitKeys(
    process.env.RATE_LIMIT_SECRET ?? "local-development-only",
    scope,
    ip,
    subject,
    localMode(),
  )) {
    const { data, error } = await db().rpc("consume_quota", {
      p_key: quota.key,
      p_limit: quota.limit,
      p_seconds: quota.seconds,
    });
    if (error)
      reject(
        "quota_database_error",
        "Submission protection is temporarily unavailable. Please try again later.",
      );
    if (!data)
      reject("quota_exceeded", "Too many requests. Try again in five minutes.");
  }
  if (
    !localMode() &&
    process.env.NODE_ENV === "production" &&
    !process.env.TURNSTILE_SECRET_KEY
  )
    reject("turnstile_secret_missing", "Security check is not configured.");
  if (process.env.TURNSTILE_SECRET_KEY) {
    const valid = await verifyTurnstile(
      {
        secret: process.env.TURNSTILE_SECRET_KEY,
        token: captcha,
        action: scope,
        hostname: new URL(siteUrl()).hostname,
        ...(ip !== "loopback" ? { remoteip: ip } : {}),
      },
      fetch,
      (reason) =>
        console.warn("submission_security_rejected", { scope, reason }),
    );
    if (!valid)
      throw new SubmissionSecurityError(
        "Please complete the security check again.",
      );
  }
}
