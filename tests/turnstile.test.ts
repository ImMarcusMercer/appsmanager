import test from "node:test";
import assert from "node:assert/strict";
import { verifyTurnstile } from "../src/lib/turnstile";

const input = {
  token: "fresh-token",
  secret: "test-secret",
  hostname: "find-ph.vercel.app",
  action: "signin" as const,
  remoteip: "203.0.113.1",
};
function result(value: unknown, status = 200) {
  return (async () => Response.json(value, { status })) as typeof fetch;
}
test("Turnstile gates the handler on strict success, exact action and deployment hostname", async () => {
  assert.equal(
    await verifyTurnstile(
      input,
      result({ success: true, action: "signin", hostname: input.hostname }),
    ),
    true,
  );
  for (const value of [
    null,
    {},
    { success: "true", action: "signin", hostname: input.hostname },
    { success: false, action: "signin", hostname: input.hostname },
    { success: true, action: "signup", hostname: input.hostname },
    { success: true, hostname: input.hostname },
    { success: true, action: "signin", hostname: "localhost" },
    { success: true, action: "signin", hostname: "preview.vercel.app" },
  ]) {
    assert.equal(await verifyTurnstile(input, result(value)), false);
  }
});
test("invalid tokens are rejected before contacting Cloudflare", async () => {
  let requests = 0;
  const fetcher = (async () => {
    requests++;
    throw new Error("unexpected call");
  }) as typeof fetch;
  for (const token of [undefined, "", "   ", "x".repeat(2049), 123])
    assert.equal(await verifyTurnstile({ ...input, token }, fetcher), false);
  assert.equal(requests, 0);
});
test("Siteverify uses POST, server credentials, trusted client IP and a bounded request", async () => {
  const fetcher = (async (url, options) => {
    assert.equal(
      url,
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    );
    assert.equal(options?.method, "POST");
    assert.equal(options?.cache, "no-store");
    assert.ok(options?.signal);
    const body = options?.body as URLSearchParams;
    assert.equal(body.get("response"), input.token);
    assert.equal(body.get("secret"), input.secret);
    assert.equal(body.get("remoteip"), input.remoteip);
    return Response.json({
      success: true,
      action: input.action,
      hostname: input.hostname,
    });
  }) as typeof fetch;
  assert.equal(await verifyTurnstile(input, fetcher), true);
});
test("network failures, invalid JSON, HTTP errors and token replays fail closed", async () => {
  assert.equal(
    await verifyTurnstile(input, (async () => {
      throw new Error("network");
    }) as typeof fetch),
    false,
  );
  assert.equal(
    await verifyTurnstile(
      input,
      (async () => new Response("bad JSON")) as typeof fetch,
    ),
    false,
  );
  assert.equal(
    await verifyTurnstile(
      input,
      result(
        { success: true, action: input.action, hostname: input.hostname },
        503,
      ),
    ),
    false,
  );
  let used = false;
  const fetcher = (async () => {
    if (used)
      return Response.json({
        success: false,
        "error-codes": ["timeout-or-duplicate"],
      });
    used = true;
    return Response.json({
      success: true,
      action: input.action,
      hostname: input.hostname,
    });
  }) as typeof fetch;
  assert.equal(await verifyTurnstile(input, fetcher), true);
  assert.equal(await verifyTurnstile(input, fetcher), false);
});

test("failure diagnostics identify the cause without exposing tokens or secrets", async () => {
  const reasons: string[] = [];
  await verifyTurnstile(
    input,
    result({
      success: false,
      "error-codes": ["invalid-input-secret", input.secret, input.token],
    }),
    (reason) => reasons.push(reason),
  );
  assert.deepEqual(reasons, ["siteverify_invalid-input-secret"]);
  await verifyTurnstile(
    input,
    result({ success: true, action: "signup", hostname: input.hostname }),
    (reason) => reasons.push(reason),
  );
  await verifyTurnstile(
    input,
    result({ success: true, action: "signin", hostname: "different.example" }),
    (reason) => reasons.push(reason),
  );
  assert.deepEqual(reasons.slice(1), ["action_mismatch", "hostname_mismatch"]);
  assert.ok(!JSON.stringify(reasons).includes(input.secret));
  assert.ok(!JSON.stringify(reasons).includes(input.token));
});
