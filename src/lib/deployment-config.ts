import { gmailSettings } from "./gmail-config";
type Environment = Record<string, string | undefined>;

export function publicOrigin(value: string | undefined, local = false) {
  if (!value) throw new Error("Site URL is not configured.");
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Invalid site URL.");
  }
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/" ||
    (url.protocol !== "https:" && !(local && url.protocol === "http:"))
  )
    throw new Error(
      "Site URL must be an HTTPS origin without credentials, path, or query.",
    );
  return url.origin;
}

export function emailDeliveryAllowed(env: Environment) {
  // Preview deployments must never deliver queued messages to real testers.
  return (
    (!env.VERCEL || env.VERCEL_ENV === "production") &&
    env.EMAIL_DELIVERY_ENABLED === "true"
  );
}

export function deploymentIssues(env: Environment): string[] {
  const issues: string[] = [];
  const required = [
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_SECRET_KEY",
    "NEXT_PUBLIC_SITE_URL",
    "TURNSTILE_SECRET_KEY",
    "NEXT_PUBLIC_TURNSTILE_SITE_KEY",
    "OPERATOR_NAME",
    "PRIVACY_CONTACT_EMAIL",
  ];
  if (env.VERCEL_ENV !== "preview")
    required.push("GMAIL_USER", "GMAIL_APP_PASSWORD");
  if (env.VERCEL_ENV !== "preview") {
    try {
      gmailSettings(env);
    } catch {
      issues.push(
        "Configure GMAIL_USER and a valid 16-character GMAIL_APP_PASSWORD.",
      );
    }
  }
  for (const key of required)
    if (!env[key]?.trim()) issues.push(`${key} is required.`);
  for (const key of ["CRON_SECRET", "RATE_LIMIT_SECRET"]) {
    if ((env[key]?.length ?? 0) < 32 || /\s/.test(env[key] ?? ""))
      issues.push(
        `${key} must contain at least 32 non-whitespace characters; generate a random secret.`,
      );
  }
  if (env.CRON_SECRET && env.CRON_SECRET === env.RATE_LIMIT_SECRET)
    issues.push("CRON_SECRET and RATE_LIMIT_SECRET must be different.");
  for (const key of ["NEXT_PUBLIC_SITE_URL", "NEXT_PUBLIC_SUPABASE_URL"]) {
    try {
      publicOrigin(env[key]);
    } catch {
      issues.push(
        `${key} must be an HTTPS origin without credentials, path, or query.`,
      );
    }
  }
  if (
    env.PRIVACY_CONTACT_EMAIL &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.PRIVACY_CONTACT_EMAIL)
  )
    issues.push("PRIVACY_CONTACT_EMAIL must be a valid contact email.");
  if (env.VERCEL_ENV !== "preview" && !emailDeliveryAllowed(env))
    issues.push("EMAIL_DELIVERY_ENABLED must be true for production delivery.");
  if (env.VERCEL && !["production", "preview"].includes(env.VERCEL_ENV ?? ""))
    issues.push(
      "VERCEL_ENV must identify production or preview for deployment.",
    );
  if (
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY &&
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY === env.SUPABASE_SECRET_KEY
  )
    issues.push(
      "The public Supabase key must differ from the server secret key.",
    );
  const publicKey = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
  if (publicKey.startsWith("sb_secret_"))
    issues.push("The Supabase server secret cannot be used as a public key.");
  // Legacy Supabase JWT keys may still be used; never expose a service-role JWT.
  if (publicKey.split(".").length === 3) {
    try {
      const claims = JSON.parse(
        Buffer.from(publicKey.split(".")[1], "base64url").toString(),
      );
      if (claims.role !== "anon")
        issues.push("A legacy public Supabase key must have the anon role.");
    } catch {
      issues.push("The legacy public Supabase key is malformed.");
    }
  }
  return issues;
}
