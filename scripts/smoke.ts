// Run against the local development server only. Creates fixtures for the checks.
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { readFile, appendFile } from "node:fs/promises";
import sharp from "sharp";
const base = "http://localhost:3000";
const suffix = randomUUID().slice(0, 8),
  email = `find-smoke-${suffix}@example.test`,
  password = randomBytes(20).toString("hex");
const decode = (s: string) =>
  s
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'")
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
let cookie = "";
async function page(path: string, authenticated = true) {
  return await fetch(base + path, {
    headers: authenticated && cookie ? { Cookie: cookie } : {},
    redirect: "manual",
  });
}
async function submit(
  path: string,
  marker: string,
  values: Record<string, string | Blob>,
  authenticated = true,
) {
  const html = await (await page(path, authenticated)).text();
  const form = [...html.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)]
    .map((m) => m[0])
    .find((f) => f.includes(marker));
  assert.ok(form, `Form missing on ${path}: ${marker}`);
  const body = new FormData();
  for (const match of form.matchAll(/<input\b[^>]*type="hidden"[^>]*>/g)) {
    const name = /name="([^"]+)"/.exec(match[0])?.[1],
      value = /value="([^"]*)"/.exec(match[0])?.[1] ?? "";
    if (name) body.set(decode(name), decode(value));
  }
  for (const [name, value] of Object.entries(values)) body.set(name, value);
  const response = await fetch(base + path, {
    method: "POST",
    body,
    headers: {
      Origin: base,
      ...(authenticated && cookie ? { Cookie: cookie } : {}),
    },
    redirect: "manual",
  });
  const setCookie = response.headers
    .getSetCookie()
    .find((v) => v.startsWith("find_session="));
  if (setCookie) cookie = setCookie.split(";")[0];
  return response;
}
async function main() {
  const adminCredentials: { email: string; password: string } = JSON.parse(
    await readFile(".data/smoke-admin.json", "utf8"),
  );
  await appendFile(
    ".data/smoke-fixtures.jsonl",
    JSON.stringify({ email, slug: `smoke-${suffix}` }) + "\n",
  );
  assert.equal((await page("/")).status, 200);
  for (const slug of ["bhfind", "foodfind", "mortal-blade"])
    assert.equal((await page(`/apps/${slug}`)).status, 200);
  assert.equal((await page("/api/admin/export")).status, 404);
  assert.equal(
    (
      await fetch(base + "/api/local/promote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      })
    ).status,
    404,
  );
  console.log("PASS: guest browsing and private endpoint protection");
  assert.equal(
    (
      await submit(
        "/sign-up",
        'name="confirm"',
        { email, password, confirm: password },
        false,
      )
    ).status,
    303,
  );
  assert.ok(cookie);
  assert.match(await (await page("/account")).text(), /member/);
  assert.equal((await page("/api/admin/export")).status, 404);
  for (const authenticated of [false, true]) {
    const publicHtml = await (await page("/", authenticated)).text();
    assert.doesNotMatch(publicHtml, /href="\/admin(?:\/|")/);
    for (const path of [
      "/admin",
      "/admin/login",
      "/admin/apps/new",
      "/admin/outbox",
      "/admin/apps/11111111-1111-4111-8111-111111111111",
      "/admin/apps/11111111-1111-4111-8111-111111111111/registrations",
    ]) {
      const response = await page(path, authenticated);
      assert.equal(response.status, 404, path);
      assert.doesNotMatch(
        await response.text(),
        /App Management|Email templates|Administrator access required/,
      );
    }
    assert.equal(
      (
        await fetch(base + "/api/admin/process", {
          method: "POST",
          headers: {
            Origin: base,
            ...(authenticated ? { Cookie: cookie } : {}),
          },
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await page(
          "/api/admin/export?app=11111111-1111-4111-8111-111111111111",
          authenticated,
        )
      ).status,
      404,
    );
  }
  const forged = await fetch(base + "/admin", {
    headers: {
      Cookie: "find_session=" + "a".repeat(64),
      "x-role": "admin",
      "x-user-role": "admin",
      "x-middleware-subrequest": "proxy",
    },
    redirect: "manual",
  });
  assert.equal(forged.status, 404);
  console.log("PASS: sign-up creates a member, without admin privileges");
  const memberCookie = cookie;
  const signedInAdmin = await submit(
    "/sign-in",
    'name="password"',
    adminCredentials,
    false,
  );
  assert.equal(signedInAdmin.status, 303);
  assert.equal((await page("/admin")).status, 200);
  let response = await submit("/admin/apps/new", 'name="name"', {
    name: "Smoke Test",
    slug: `smoke-${suffix}`,
    description: "A temporary app created to check the application workflow.",
    category: "Testing",
    status: "Closed Testing",
    published: "on",
    registration_enabled: "on",
  });
  assert.equal(response.status, 303);
  const edit = response.headers.get("location")!.split("?")[0];
  // A member with a copied action identifier must still be unable to mutate apps.
  const adminCookie = cookie;
  cookie = memberCookie;
  const actionPage = await (
    await fetch(base + edit, { headers: { Cookie: adminCookie } })
  ).text();
  const actionForm = [...actionPage.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)]
    .map((m) => m[0])
    .find((f) => f.includes('name="name"'))!;
  const unauthorizedBody = new FormData();
  for (const input of actionForm.matchAll(/<input\b[^>]*>/g)) {
    const name = /name="([^"]+)"/.exec(input[0])?.[1],
      value = /value="([^"]*)"/.exec(input[0])?.[1] ?? "";
    if (name) unauthorizedBody.set(decode(name), decode(value));
  }
  unauthorizedBody.set("name", "Unauthorized change");
  const denied = await fetch(base + "/", {
    method: "POST",
    body: unauthorizedBody,
    headers: { Origin: base, Cookie: memberCookie },
    redirect: "manual",
  });
  assert.ok(denied.status >= 400);
  cookie = adminCookie;
  assert.doesNotMatch(await (await page(edit)).text(), /Unauthorized change/);
  assert.match(edit, /\/admin\/apps\/[a-f0-9-]+/);
  const appId = edit.split("/").pop()!;
  console.log("PASS: administrator can create an app");
  response = await submit(edit, 'name="subject"', {
    app_id: appId,
    kind: "verification",
    subject: "Testing {{app_name}}",
    body: "Confirm: {{verification_url}}\nWithdraw: {{withdrawal_url}}",
  });
  assert.equal(response.status, 303);
  const formPage = await (await page(`/apps/smoke-${suffix}`, false)).text();
  assert.match(formPage, /Smoke Test/);
  response = await submit(
    `/apps/smoke-${suffix}`,
    'name="consent"',
    { appId, email, consent: "on", website: "" },
    false,
  );
  assert.equal(response.status, 200);
  response = await fetch(base + "/api/admin/process", {
    method: "POST",
    headers: { Origin: base, Cookie: cookie },
  });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.ok(result.sent >= 1, JSON.stringify(result));
  const outbox = await (await page("/admin/outbox")).text();
  assert.match(outbox, /Testing Smoke Test/);
  const token = /registration\/verify\?token=([a-f0-9]{64})/.exec(outbox)?.[1];
  assert.ok(token);
  response = await submit(
    "/registration/verify?token=" + token,
    'name="token"',
    { token, action: "verify" },
    false,
  );
  assert.equal(response.status, 303);
  const csv = await (
    await page(`/api/admin/export?app=${appId}&format=registrations`)
  ).text();
  assert.match(csv, new RegExp(email.replaceAll(".", "\\.")));
  assert.match(csv, /pending/);
  console.log(
    "PASS: per-app templates, guest registration, verification, and CSV",
  );
  const png = await sharp({
    create: { width: 10, height: 10, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  response = await submit(edit, 'name="kind" value="logo"', {
    app_id: appId,
    image: new File([png], "test.png", { type: "image/png" }),
    alt_text: "Temporary image",
  });
  assert.equal(response.status, 200);
  const withImage = await (await page(`/apps/smoke-${suffix}`, false)).text();
  const media = /src="(\/media\/[a-f0-9-]+)"/.exec(withImage)?.[1];
  assert.ok(media);
  assert.ok(!withImage.includes("A closer look"), "Logo must not be listed as a preview");
  assert.equal((await page(media, false)).status, 200);
  response = await submit(edit, 'name="kind" value="preview"', {
    app_id: appId,
    image: new File([png], "preview.png", { type: "image/png" }),
    alt_text: "Temporary preview",
  });
  assert.equal(response.status, 200);
  const withPreview = await (await page(`/apps/smoke-${suffix}`, false)).text();
  assert.ok(withPreview.includes("A closer look"));
  const gallery = /<div class="detail-gallery">([\s\S]*?)<\/div>/.exec(withPreview)?.[1];
  assert.ok(gallery, "Preview gallery must be rendered");
  const previewSources = [...new Set([...gallery.matchAll(/src="(\/media\/[a-f0-9-]+)"/g)].map(match => match[1]))];
  assert.equal(previewSources.length, 1, "Only the preview belongs in the gallery");
  assert.ok(!previewSources.includes(media), "The logo must stay outside the gallery");
  const previewMedia = previewSources.find(src => src !== media)!;
  assert.equal((await page(previewMedia, false)).status, 200);
  response = await submit(edit, 'name="name"', {
    name: "Smoke Test",
    slug: `smoke-${suffix}`,
    description: "A temporary app created to check the application workflow.",
    category: "Testing",
    status: "Closed Testing",
    registration_enabled: "on",
  });
  assert.equal(response.status, 303);
  assert.equal((await page(`/apps/smoke-${suffix}`, false)).status, 404);
  assert.equal((await page(media, false)).status, 404);
  assert.equal((await page(previewMedia, false)).status, 404);
  assert.equal((await page(media)).status, 200);
  console.log("PASS: separate logo/preview uploads, logo cover fallback, gallery and draft media authorization");
  const withdrawalToken=/registration\/withdraw\?token=([a-f0-9]{64})/.exec(outbox)?.[1];
  assert.ok(withdrawalToken);
  response=await submit('/registration/withdraw?token='+withdrawalToken,'name="token"',{token:withdrawalToken,action:'withdraw'},false);
  assert.equal(response.status,303);
  const registrationPage=edit+'/registrations';
  response=await submit(registrationPage,'Delete registration data',{});
  assert.equal(response.status,200);
  assert.doesNotMatch(await (await page(`/api/admin/export?app=${appId}&format=registrations`)).text(),new RegExp(email.replaceAll('.','\\.')));
  console.log('PASS: withdrawal and audited registration-data deletion');
  const oldAdminCookie = cookie;
  response = await submit("/account", "Sign out", {});
  assert.equal(response.status, 303);
  assert.equal((await page("/api/admin/export")).status, 404);
  assert.equal(
    (
      await fetch(base + "/api/admin/export?app=" + appId, {
        headers: { Cookie: oldAdminCookie },
      })
    ).status,
    404,
  );
  response = await submit(
    "/sign-in",
    'name="password"',
    adminCredentials,
    false,
  );
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), "/admin");
  console.log(
    "PASS: sign-out revokes the session and sign-in restores the admin role",
  );
  console.log(
    "All local workflow checks passed. Fixture is unpublished; clean up after stopping the server.",
  );
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
