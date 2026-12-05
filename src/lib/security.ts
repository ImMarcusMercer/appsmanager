import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { db } from "./supabase";
import { localMode } from "./local-database";
import { clientAddress, limitKeys } from "./security-policy";
import { z } from "zod";
import { publicOrigin } from "./deployment-config";
export const token = () => randomBytes(32).toString("hex");
export const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export function siteUrl() {
  const url =
    process.env.NEXT_PUBLIC_SITE_URL ??
    (localMode() ? "http://localhost:3000" : undefined);
  return publicOrigin(url, localMode());
}
export async function guardSubmission(
  captcha?: string,
  scope = "registration",
  subject = "",
) {
  const h = await headers();
  if (h.get("origin") !== siteUrl()) throw new Error("Invalid request origin.");
  if (
    !localMode() &&
    process.env.NODE_ENV === "production" &&
    ["signup", "registration"].includes(scope) &&
    (!process.env.OPERATOR_NAME?.trim() ||
      !z.email().safeParse(process.env.PRIVACY_CONTACT_EMAIL).success)
  )
    throw new Error("Registration is not open yet.");
  if (!process.env.RATE_LIMIT_SECRET && !localMode())
    throw new Error("Registration protection is not configured.");
  const ip = clientAddress(
    h,
    Boolean(process.env.VERCEL),
    localMode(),
    process.env.TRUSTED_CLIENT_IP_HEADER,
  );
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
    if (error || !data)
      throw new Error("Too many requests. Try again in five minutes.");
  }
  if (
    !localMode() &&
    process.env.NODE_ENV === "production" &&
    !process.env.TURNSTILE_SECRET_KEY
  )
    throw new Error("Spam protection is not configured.");
  if (process.env.TURNSTILE_SECRET_KEY) {
    const response = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body: new URLSearchParams({
          secret: process.env.TURNSTILE_SECRET_KEY,
          response: captcha ?? "",
        }),
        signal: AbortSignal.timeout(10000),
      },
    );
    const result = await response.json();
    if (!result.success || result.hostname !== new URL(siteUrl()).hostname)
      throw new Error("Please complete the security check again.");
  }
}
