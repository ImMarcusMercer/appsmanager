import test from "node:test";
import assert from "node:assert/strict";
import {
  canTransition,
  csvEmails,
  registrationInput,
  appInput,
} from "../src/lib/domain";
test("registration requires explicit consent and normalizes only casing", () => {
  const base = {
    appId: "11111111-1111-4111-8111-111111111111",
    email: "Person+tag@Example.com",
    consent: true,
  };
  assert.equal(registrationInput.parse(base).email, "person+tag@example.com");
  assert.equal(
    registrationInput.safeParse({ ...base, consent: false }).success,
    false,
  );
  assert.equal(
    registrationInput.safeParse({ ...base, website: "spam" }).success,
    false,
  );
  assert.equal(
    registrationInput.safeParse({ ...base, email: "not-an-email" }).success,
    false,
  );
});
test("access cannot skip review or verification and withdrawal is terminal", () => {
  assert.equal(canTransition("unverified", "approved"), false);
  assert.equal(canTransition("pending", "added"), false);
  assert.equal(canTransition("approved", "added"), true);
  assert.equal(canTransition("added", "invited"), true);
  assert.equal(canTransition("withdrawn", "approved"), false);
});
test("CSV excludes formula prefixes, escapes quotes and preserves existing testers", () => {
  assert.equal(
    csvEmails([
      "ok@example.com",
      "+cmd@example.com",
      "=cmd@example.com",
      'a"b@example.com',
    ]),
    '"ok@example.com"\r\n"a""b@example.com"',
  );
});
test("app slugs cannot contain path traversal", () => {
  assert.equal(
    appInput.safeParse({
      name: "App",
      slug: "../admin",
      summary: "Enough description",
      description: "A description that is long enough.",
      category: "Tools",
      status: "Coming Soon",
      published: false,
      registration_enabled: false,
      package_name: "",
    }).success,
    false,
  );
});
