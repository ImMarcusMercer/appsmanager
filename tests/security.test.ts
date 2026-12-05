import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import {
  matchesSecret,
  clientAddress,
  limitKeys,
  privilegedAssurance,
} from "../src/lib/security-policy";
import { sanitizeImage } from "../src/lib/image-processing";
test("secret comparison rejects malformed headers without throwing", () => {
  assert.equal(matchesSecret("é".repeat(16), "a".repeat(16)), false);
  assert.equal(matchesSecret("", ""), false);
  assert.equal(matchesSecret("Bearer abc", "Bearer abc"), true);
  assert.equal(matchesSecret("Bearer def", "Bearer abc"), false);
});
test("untrusted forwarding headers cannot select a production client address", () => {
  const headers = new Headers({
    "x-forwarded-for": "1.2.3.4",
    "x-vercel-forwarded-for": "5.6.7.8",
  });
  assert.throws(() => clientAddress(headers, false, false), /not configured/);
  assert.equal(clientAddress(headers, true, false), "5.6.7.8");
  assert.throws(() => clientAddress(new Headers(), true, false), /unavailable/);
  assert.equal(clientAddress(headers, false, true), "loopback");
});
test("account limits are independent for users sharing a network", () => {
  const a = limitKeys("secret", "signin", "1.2.3.4", "A@example.com", false),
    b = limitKeys("secret", "signin", "1.2.3.4", "B@example.com", false);
  assert.equal(a[0].key, b[0].key);
  assert.notEqual(a[1].key, b[1].key);
  assert.equal(a[1].seconds, 300);
  assert.ok(a[0].limit > a[1].limit);
  assert.equal(
    a[1].key,
    limitKeys("secret", "signin", "1.2.3.4", "a@example.com", false)[1].key,
  );
});
test("privileged access requires recent MFA, not just role or password claims", () => {
  const now = Date.now(),
    timestamp = Math.floor(now / 1000);
  assert.equal(
    privilegedAssurance(
      { aal: "aal1", amr: [{ method: "password", timestamp }] },
      now,
    ),
    false,
  );
  assert.equal(
    privilegedAssurance(
      { aal: "aal2", amr: [{ method: "totp", timestamp: timestamp - 901 }] },
      now,
    ),
    false,
  );
  assert.equal(
    privilegedAssurance(
      { aal: "aal2", amr: [{ method: "totp", timestamp }] },
      now,
    ),
    true,
  );
  assert.equal(
    privilegedAssurance(
      { aal: "aal2", amr: [{ method: "totp", timestamp: timestamp + 10000 }] },
      now,
    ),
    false,
  );
});
test("image decoder rejects signatures without pixels and strips metadata on output", async () => {
  await assert.rejects(
    sanitizeImage(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    /valid PNG/,
  );
  await assert.rejects(
    sanitizeImage(
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"></svg>',
      ),
    ),
    /valid PNG/,
  );
  const source = await sharp({
    create: { width: 20, height: 20, channels: 3, background: "red" },
  })
    .withMetadata()
    .png()
    .toBuffer();
  const result = await sanitizeImage(source),
    metadata = await sharp(result).metadata();
  assert.equal(metadata.format, "webp");
  assert.equal(metadata.width, 20);
  assert.equal(metadata.exif, undefined);
  const giant = await sharp({
    create: { width: 4097, height: 1, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  await assert.rejects(sanitizeImage(giant), /4096/);
});
