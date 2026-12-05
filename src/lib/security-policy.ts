import { createHmac, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
export function matchesSecret(actual: string, expected: string) {
  const a = Buffer.from(actual),
    b = Buffer.from(expected);
  return b.length > 0 && a.length === b.length && timingSafeEqual(a, b);
}
export function clientAddress(
  headers: Headers,
  vercel: boolean,
  local: boolean,
  trustedHeader?: string,
) {
  if (local) return "loopback";
  const header = vercel ? "x-vercel-forwarded-for" : trustedHeader;
  if (!header)
    throw new Error("Trusted client address header is not configured.");
  const ip = headers.get(header)?.split(",")[0].trim();
  if (!ip || !isIP(ip))
    throw new Error("Trusted client address is unavailable.");
  return ip;
}
export function limitKeys(
  secret: string,
  scope: string,
  ip: string,
  subject: string,
  local: boolean,
) {
  const key = (value: string) =>
    createHmac("sha256", secret).update(value).digest("hex");
  // Short per-account windows; the broad network quota tolerates shared NATs.
  return [
    {
      key: key(`${scope}:network:${ip}`),
      limit: local ? 1000 : 200,
      seconds: 300,
    },
    {
      key: key(`${scope}:subject:${subject.trim().toLowerCase()}`),
      limit: 10,
      seconds: 300,
    },
  ];
}
export function privilegedAssurance(
  claims: Record<string, unknown> | null,
  now = Date.now(),
) {
  if (claims?.aal !== "aal2" || !Array.isArray(claims.amr)) return false;
  return claims.amr.some((entry: unknown) => {
    if (typeof entry !== "object" || !entry) return false;
    const item = entry as { method?: string; timestamp?: number };
    return (
      ["totp", "phone", "webauthn"].includes(item.method ?? "") &&
      typeof item.timestamp === "number" &&
      item.timestamp * 1000 <= now + 30000 &&
      item.timestamp * 1000 >= now - 15 * 60 * 1000
    );
  });
}
