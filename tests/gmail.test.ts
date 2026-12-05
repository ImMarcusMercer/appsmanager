import test from "node:test";
import assert from "node:assert/strict";
import nodemailer from "nodemailer";
import {
  gmailSettings,
  smtpAttemptExists,
  smtpRejected,
} from "../src/lib/gmail-config";
import { sendGmail } from "../src/lib/gmail";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";

const settings = gmailSettings({
  GMAIL_USER: "Find@Gmail.com",
  GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop",
});
test("Gmail configuration uses authenticated TLS and validates App Passwords", () => {
  assert.equal(settings.host, "smtp.gmail.com");
  assert.equal(settings.port, 465);
  assert.equal(settings.secure, true);
  assert.equal(settings.tls.rejectUnauthorized, true);
  assert.equal(settings.auth.pass, "abcdefghijklmnop");
  assert.equal(settings.auth.user, "find@gmail.com");
  assert.throws(() =>
    gmailSettings({
      GMAIL_USER: "not-an-email",
      GMAIL_APP_PASSWORD: "abcdefghijklmnop",
    }),
  );
  assert.throws(() =>
    gmailSettings({
      GMAIL_USER: "find@gmail.com",
      GMAIL_APP_PASSWORD: "password",
    }),
  );
});
test("Gmail mail transport preserves content but rejects stored sender/envelope and attachment overrides", async () => {
  let rendered = "";
  const transport = nodemailer.createTransport({
    name: "offline-capture",
    version: "1",
    send(mail, callback) {
      const chunks: Buffer[] = [];
      const stream = mail.message.createReadStream();
      stream.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
      stream.on("error", callback);
      stream.on("end", () => {
        rendered = Buffer.concat(chunks).toString();
        callback(null, {
          envelope: mail.message.getEnvelope(),
          accepted: ["tester@example.com"],
          rejected: [],
          messageId: mail.message.messageId(),
        });
      });
    },
  });
  const id = "11111111-1111-4111-8111-111111111111";
  const providerId = await sendGmail(
    id,
    {
      from: "attacker@example.com",
      to: ["tester@example.com"],
      subject: "Verify BHFind",
      text: "Verification link and withdrawal link.",
      envelope: { to: "attacker@example.com" },
      attachments: [{ path: "file-that-must-never-be-read" }],
      html: "unsafe override",
    },
    settings,
    transport,
  );
  assert.equal(providerId, `<find-${id}@gmail.com>`);
  assert.match(rendered, /From: FIND <find@gmail.com>/);
  assert.match(rendered, /To: tester@example.com/);
  assert.match(rendered, /Verification link and withdrawal link/);
  assert.ok(!rendered.includes("attacker@example.com"));
  assert.ok(!rendered.includes("unsafe override"));
  await assert.rejects(
    sendGmail(
      id,
      {
        to: ["one@example.com", "two@example.com"],
        subject: "test",
        text: "test",
      },
      settings,
      transport,
    ),
  );
});
test("only explicit SMTP rejection is safe to retry automatically", () => {
  assert.equal(smtpRejected({ responseCode: 451 }), true);
  assert.equal(smtpRejected({ responseCode: 535 }), true);
  assert.equal(smtpRejected({ code: "ETIMEDOUT" }), false);
  assert.equal(
    smtpRejected(new Error("Database write failed after acceptance")),
    false,
  );
  assert.equal(smtpRejected(null), false);
  assert.equal(smtpAttemptExists("gmail-attempt:job"), true);
  assert.equal(smtpAttemptExists(null), false);
});
test("a reclaimed SMTP job retains its durable attempt marker after a worker crash", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(
      "create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key);",
    );
    await pg.exec(
      (await readFile("supabase/migrations/001_portal.sql", "utf8")).replace(
        "create extension if not exists pgcrypto;",
        "",
      ),
    );
    await pg.exec(`insert into apps(id,slug,name,summary,description,category,status) values('11111111-1111-4111-8111-111111111111','test','Test','Test','Test','Tools','Closed Testing');
      insert into tester_registrations(id,app_id,email,consent_version,withdrawal_hash) values('22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','tester@example.com','test','hash');
      insert into invitation_jobs(registration_id,kind,idempotency_key,payload) values('22222222-2222-4222-8222-222222222222','verification','test','{}');`);
    const first = await pg.query<{ id: string; lease_token: string }>(
      "select * from claim_email_jobs()",
    );
    await pg.query(
      "update invitation_jobs set provider_message_id=$1,claimed_at=now()-interval '6 minutes' where id=$2",
      [`gmail-attempt:${first.rows[0].id}`, first.rows[0].id],
    );
    const next = await pg.query<{
      lease_token: string;
      provider_message_id: string;
    }>("select * from claim_email_jobs()");
    assert.notEqual(next.rows[0].lease_token, first.rows[0].lease_token);
    assert.equal(smtpAttemptExists(next.rows[0].provider_message_id), true);
  } finally {
    await pg.close();
  }
});
