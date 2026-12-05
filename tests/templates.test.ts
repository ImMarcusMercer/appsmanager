import test from "node:test";
import assert from "node:assert/strict";
import {
  defaultTemplates,
  renderTemplate,
  templateInput,
} from "../src/lib/email-templates";
const app_id = "11111111-1111-4111-8111-111111111111";
test("templates require the correct action and withdrawal links", () => {
  assert.ok(
    templateInput.safeParse({
      app_id,
      kind: "verification",
      ...defaultTemplates.verification,
    }).success,
  );
  assert.ok(
    templateInput.safeParse({
      app_id,
      kind: "invitation",
      ...defaultTemplates.invitation,
    }).success,
  );
  assert.equal(
    templateInput.safeParse({
      app_id,
      kind: "verification",
      subject: "Hello",
      body: "No links here",
    }).success,
    false,
  );
  assert.equal(
    templateInput.safeParse({
      app_id,
      kind: "invitation",
      subject: "{{secret}}",
      body: defaultTemplates.invitation.body,
    }).success,
    false,
  );
  assert.equal(
    templateInput.safeParse({
      app_id,
      kind: "invitation",
      subject: "Hello\r\nInjected header",
      body: defaultTemplates.invitation.body,
    }).success,
    false,
  );
});
test("email substitution is one pass and keeps values as plain text", () => {
  assert.equal(
    renderTemplate("Try {{ app_name }}: {{testing_url}}", {
      app_name: "{{email}}",
      testing_url: "https://example.com",
    }),
    "Try {{email}}: https://example.com",
  );
});
