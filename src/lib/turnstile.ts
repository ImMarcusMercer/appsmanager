import type { TurnstileAction } from "./turnstile-policy";
export type { TurnstileAction } from "./turnstile-policy";

type Verification = {
  token: unknown;
  secret: string;
  action: TurnstileAction;
  hostname: string;
  remoteip?: string;
};

export async function verifyTurnstile(
  input: Verification,
  request = fetch,
  onRejected: (reason: string) => void = () => {},
) {
  const reject = (reason: string) => {
    onRejected(reason);
    return false;
  };
  if (
    typeof input.token !== "string" ||
    !input.token.trim() ||
    input.token.length > 2048 ||
    !input.secret.trim() ||
    !input.hostname
  )
    return reject("invalid_token_or_configuration");
  try {
    const body = new URLSearchParams({
      secret: input.secret,
      response: input.token,
    });
    if (input.remoteip) body.set("remoteip", input.remoteip);
    const response = await request(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
        signal: AbortSignal.timeout(10000),
        cache: "no-store",
      },
    );
    if (!response.ok) return reject("siteverify_http_error");
    const result = await response.json();
    if (result?.success !== true) {
      const known = [
        "missing-input-secret",
        "invalid-input-secret",
        "missing-input-response",
        "invalid-input-response",
        "timeout-or-duplicate",
        "bad-request",
        "internal-error",
      ];
      const codes = Array.isArray(result?.["error-codes"])
        ? known.filter((code) => result["error-codes"].includes(code))
        : [];
      return reject(
        codes.length ? `siteverify_${codes.join(",")}` : "siteverify_rejected",
      );
    }
    if (result.action !== input.action) return reject("action_mismatch");
    if (result.hostname !== input.hostname) return reject("hostname_mismatch");
    return true;
  } catch {
    return reject("siteverify_network_or_json_error");
  }
}
