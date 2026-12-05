// Read-only HTTP regression checks; database/image/security regressions live in tests/.
import assert from "node:assert/strict";
async function main() {
  const base = process.env.AUDIT_BASE_URL ?? "http://localhost:3000";
  const response = await fetch(base);
  assert.equal(response.status, 200);
  const html = await response.text(),
    csp = response.headers.get("content-security-policy");
  assert.ok(csp);
  const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
  assert.ok(nonce);
  assert.ok(html.includes(`nonce="${nonce}"`));
  const second = await fetch(base);
  assert.notEqual(second.headers.get("content-security-policy"), csp);
  assert.ok(csp.includes("object-src 'none'"));
  assert.ok(csp.includes("frame-ancestors 'none'"));
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-frame-options"), "DENY");
  assert.ok(response.headers.get("cache-control")?.includes("no-store"));
  if (process.env.AUDIT_EXPECT_PRODUCTION === "true") {
    assert.ok(csp.includes("upgrade-insecure-requests"));
    assert.ok(!csp.includes("'unsafe-eval'"));
    const scripts = csp.split(";").find((directive) => directive.trim().startsWith("script-src"));
    assert.ok(scripts && !scripts.includes("'unsafe-inline'"));
    assert.equal(response.headers.get("strict-transport-security"), "max-age=31536000");
  }
  for (const path of [
    "/admin",
    "/admin/login",
    "/admin/apps/new",
    "/admin/outbox",
    "/admin/registrations",
    "/api/admin/export",
    "/api/local/promote",
    "/account/security",
  ]) {
    const r = await fetch(base + path, {
      headers: { Cookie: "find_session=" + "f".repeat(64), "x-role": "admin" },
      redirect: "manual",
    });
    assert.equal(r.status, 404, path);
  }
  assert.equal(
    (
      await fetch(base + "/api/admin/process", {
        method: "POST",
        headers: { Origin: base },
      })
    ).status,
    404,
  );
  assert.equal((await fetch(base + "/api/cron/maintenance")).status, 401);
  assert.equal((await fetch(base + "/api/cron/invitations")).status, 401);
  for (const path of [
    "/media-missing",
    "/faviconXico",
    "/_next/image-missing",
  ]) {
    const r = await fetch(base + path);
    assert.equal(r.status, 404, path);
    assert.ok(
      r.headers
        .get("content-security-policy")
        ?.includes("frame-ancestors 'none'"),
      path,
    );
  }
  assert.equal(
    (
      await fetch(base + "/api/cron/invitations", {
        headers: { Authorization: "é".repeat(32) },
      })
    ).status,
    401,
  );
  console.log(
    "PASS: per-request CSP nonces, hidden admin routes, forged sessions, queue protection, and malformed cron headers.",
  );
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
