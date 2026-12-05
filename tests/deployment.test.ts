import test from "node:test";
import assert from "node:assert/strict";
import {
  deploymentIssues,
  emailDeliveryAllowed,
  publicOrigin,
} from "../src/lib/deployment-config";
import { removeLocalImage } from "../src/lib/storage-files";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";

const valid = {
  VERCEL: "1",
  VERCEL_ENV: "production",
  NEXT_PUBLIC_SITE_URL: "https://find.example",
  NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  SUPABASE_SECRET_KEY: "sb_secret_test",
  TURNSTILE_SECRET_KEY: "test",
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "test",
  CRON_SECRET: "a".repeat(64),
  RATE_LIMIT_SECRET: "b".repeat(64),
  OPERATOR_NAME: "Test operator",
  PRIVACY_CONTACT_EMAIL: "privacy@example.com",
  GMAIL_USER: "find@gmail.com",
  GMAIL_APP_PASSWORD: "abcdefghijklmnop",
  EMAIL_DELIVERY_ENABLED: "true",
};
test("deployment preflight rejects missing protection, insecure origins and public server secrets", () => {
  assert.deepEqual(deploymentIssues(valid), []);
  assert.ok(deploymentIssues({}).length > 8);
  for (const origin of [
    "http://find.example",
    "https://user:pass@find.example",
    "https://find.example/path",
    "https://find.example?token=x",
  ])
    assert.throws(() => publicOrigin(origin));
  assert.equal(
    publicOrigin("http://localhost:3000", true),
    "http://localhost:3000",
  );
  assert.ok(
    deploymentIssues({ ...valid, CRON_SECRET: "short" }).some((x) =>
      x.startsWith("CRON_SECRET"),
    ),
  );
  assert.ok(
    deploymentIssues({ ...valid, RATE_LIMIT_SECRET: valid.CRON_SECRET }).some(
      (x) => x.includes("different"),
    ),
  );
  assert.ok(
    deploymentIssues({
      ...valid,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_leak",
    }).some((x) => x.includes("server secret")),
  );
  const serviceJwt =
    "header." +
    Buffer.from(JSON.stringify({ role: "service_role" })).toString(
      "base64url",
    ) +
    ".signature";
  assert.ok(
    deploymentIssues({
      ...valid,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: serviceJwt,
    }).some((x) => x.includes("anon role")),
  );
  assert.ok(
    !JSON.stringify(
      deploymentIssues({
        ...valid,
        NEXT_PUBLIC_SITE_URL: "https://user:private@find.example",
      }),
    ).includes("private"),
  );
});
test("preview delivery stays disabled even when production email credentials are supplied", () => {
  assert.equal(emailDeliveryAllowed(valid), true);
  assert.equal(
    emailDeliveryAllowed({ ...valid, VERCEL_ENV: "preview" }),
    false,
  );
  assert.equal(
    emailDeliveryAllowed({ ...valid, VERCEL_ENV: undefined }),
    false,
  );
  assert.equal(
    emailDeliveryAllowed({ ...valid, EMAIL_DELIVERY_ENABLED: "false" }),
    false,
  );
  assert.equal(emailDeliveryAllowed({ EMAIL_DELIVERY_ENABLED: "true" }), true);
});
test("storage failures retain cleanup work; already missing files are successful deletions", async () => {
  await removeLocalImage("unused", async () => {
    throw Object.assign(new Error("gone"), { code: "ENOENT" });
  });
  for (const code of ["EACCES", "EPERM", "EIO"])
    await assert.rejects(
      removeLocalImage("unused", async () => {
        throw Object.assign(new Error(code), { code });
      }),
      new RegExp(code),
    );
});
test("storage migration overrides broad browser policies without affecting unrelated buckets", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(`create role anon; create role authenticated; create role service_role bypassrls;
      create schema storage; grant usage on schema storage to anon,authenticated,service_role;
      create table storage.objects(id int primary key,bucket_id text);
      alter table storage.objects enable row level security;
      grant all on storage.objects to anon,authenticated,service_role;
      create policy legacy_broad_access on storage.objects for all to anon,authenticated using(true) with check(true);
      insert into storage.objects values(1,'app-images'),(2,'unrelated');`);
    await pg.exec(
      await readFile("supabase/migrations/007_storage_access.sql", "utf8"),
    );
    for (const role of ["anon", "authenticated"]) {
      await pg.exec(`set role ${role}`);
      assert.deepEqual(
        (await pg.query("select id from storage.objects")).rows,
        [{ id: 2 }],
      );
      assert.equal(
        (
          await pg.query(
            "update storage.objects set bucket_id='unrelated' where id=1 returning id",
          )
        ).rows.length,
        0,
      );
      assert.equal(
        (await pg.query("delete from storage.objects where id=1 returning id"))
          .rows.length,
        0,
      );
      await assert.rejects(
        pg.query("insert into storage.objects values(3,'app-images')"),
        /row-level security/,
      );
      await assert.rejects(
        pg.query(
          "update storage.objects set bucket_id='app-images' where id=2",
        ),
        /row-level security/,
      );
      await pg.exec("reset role");
    }
    await pg.exec("set role service_role");
    assert.equal(
      (await pg.query("select * from storage.objects")).rows.length,
      2,
    );
  } finally {
    await pg.close();
  }
});
