import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
test("security migration preserves valid links, logs atomically, and limits retained secrets", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(
      "create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key); alter default privileges in schema public grant all on tables to anon,authenticated;",
    );
    for (const migration of [
      "001_portal.sql",
      "002_find.sql",
      "004_security.sql",
      "005_privacy_delete.sql",
      "006_admin_overview.sql",
      "008_least_privilege.sql",
      "009_app_media_roles.sql",
    ])
      await pg.exec(
        (await readFile("supabase/migrations/" + migration, "utf8")).replace(
          "create extension if not exists pgcrypto;",
          "",
        ),
      );
    for (const role of ["anon", "authenticated"]) {
      for (const privilege of [
        "TRUNCATE",
        "REFERENCES",
        "TRIGGER",
        "INSERT",
        "UPDATE",
        "DELETE",
      ]) {
        const check = await pg.query<{ allowed: boolean }>(
          "select has_table_privilege($1,'public.apps',$2) as allowed",
          [role, privilege],
        );
        assert.equal(check.rows[0].allowed, false, `${role} ${privilege}`);
      }
      const exposed = await pg.query(
        `select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef and has_function_privilege($1,p.oid,'EXECUTE')`,
        [role],
      );
      assert.equal(
        exposed.rows.length,
        0,
        `${role} must not execute privileged RPCs`,
      );
    }
    const admin = "22222222-2222-4222-8222-222222222222";
    await pg.query("insert into auth.users values($1)", [admin]);
    await pg.query("insert into admin_users values($1)", [admin]);
    await pg.exec("set role anon");
    await assert.rejects(
      pg.query("select * from registration_tokens"),
      /permission denied/,
    );
    await assert.rejects(
      pg.query("select admin_mutate($1,'save_app',null,'{}')", [admin]),
      /permission denied/,
    );
    await assert.rejects(
      pg.query("select maintain_privacy()"),
      /permission denied/,
    );
    await assert.rejects(
      pg.query("select admin_overview($1)", [admin]),
      /permission denied/,
    );
    await pg.exec("reset role");
    const value = {
      name: "Security Test",
      slug: "security-test",
      summary: "Security test summary",
      description: "A description for the security test app.",
      category: "Tools",
      status: "Closed Testing",
      published: true,
      registration_enabled: true,
      package_name: "",
    };
    const saved = await pg.query<{ result: { id: string } }>(
        "select admin_mutate($1,'save_app',null,$2) as result",
        [admin, JSON.stringify(value)],
      ),
      app = saved.rows[0].result.id;
    const overview = await pg.query<{
      value: { apps: number; registrations: number };
    }>("select admin_overview($1) as value", [admin]);
    assert.equal(overview.rows[0].value.apps, 1);
    assert.equal(overview.rows[0].value.registrations, 0);
    assert.equal(
      (await pg.query("select * from audit_logs where action='save_app'")).rows
        .length,
      1,
    );
    await pg.exec(
      "create function fail_log() returns trigger language plpgsql as $$ begin raise exception 'Audit failure'; end $$; create trigger fail_audit before insert on audit_logs for each row execute function fail_log();",
    );
    await assert.rejects(
      pg.query("select admin_mutate($1,'save_app',$2,$3)", [
        admin,
        app,
        JSON.stringify({ ...value, name: "Should roll back" }),
      ]),
      /Audit failure/,
    );
    assert.equal(
      (
        await pg.query<{ name: string }>("select name from apps where id=$1", [
          app,
        ])
      ).rows[0].name,
      "Security Test",
    );
    await assert.rejects(
      pg.query("select admin_export($1,$2,true)", [admin, app]),
      /Audit failure/,
    );
    await pg.exec("drop trigger fail_audit on audit_logs");
    const register = (verify: string, withdraw: string) =>
      pg.query("select register_tester($1,$2,$3,$4,$5)", [
        app,
        "tester@example.test",
        verify,
        withdraw,
        JSON.stringify({
          verificationUrl: "https://example.test/verify",
          withdrawalUrl: "https://example.test/withdraw",
        }),
      ]);
    await register("first-verify", "first-withdraw");
    await pg.exec(
      "update tester_registrations set verification_expires=now()+interval '23 hours 50 minutes'",
    );
    await register("attacker-verify", "attacker-withdraw");
    assert.equal(
      (
        await pg.query<{ verification_hash: string }>(
          "select verification_hash from tester_registrations",
        )
      ).rows[0].verification_hash,
      "first-verify",
    );
    assert.equal(
      (await pg.query("select * from invitation_jobs")).rows.length,
      1,
    );
    await pg.exec(
      "update tester_registrations set verification_expires=now()-interval '1 second'",
    );
    await register("fresh-verify", "fresh-withdraw");
    const registration = (
      await pg.query<{ id: string; withdrawal_hash: string }>(
        "select * from tester_registrations",
      )
    ).rows[0];
    assert.equal(registration.withdrawal_hash, "first-withdraw");
    assert.equal(
      (
        await pg.query(
          "select * from registration_tokens where hash='fresh-withdraw'",
        )
      ).rows.length,
      1,
    );
    assert.equal(
      (
        await pg.query<{ ok: boolean }>(
          "select use_registration_token('fresh-verify','verify') as ok",
        )
      ).rows[0].ok,
      true,
    );
    await assert.rejects(
      pg.query("select admin_delete_registration($1,$2)", [
        admin,
        registration.id,
      ]),
      /Withdraw or reject/,
    );
    const jobs = await pg.query<{ payload: object; message: unknown }>(
      "select payload,message from invitation_jobs",
    );
    assert.ok(
      jobs.rows.every(
        (j) => JSON.stringify(j.payload) === "{}" && j.message === null,
      ),
    );
    await pg.query(
      "select transition_tester_secure($1,'approved',$2,'unused','unused')",
      [registration.id, admin],
    );
    await pg.query("select admin_mutate($1,'save_testing_url',$2,$3)", [
      admin,
      app,
      JSON.stringify({
        testing_url: "https://play.google.com/apps/testing/com.test.app",
      }),
    ]);
    await pg.query(
      "select transition_tester_secure($1,'added',$2,'invite-withdraw','https://example.test/withdraw-new')",
      [registration.id, admin],
    );
    const ready = (
      await pg.query<{
        id: string;
        lease_token: string;
        payload: { withdrawalUrl: string };
      }>("select * from claim_email_jobs()")
    ).rows[0];
    assert.equal(
      ready.payload.withdrawalUrl,
      "https://example.test/withdraw-new",
    );
    await pg.query("select finish_email_job($1,$2,'provider')", [
      ready.id,
      ready.lease_token,
    ]);
    assert.equal(
      (
        await pg.query<{ text: string }>(
          "select payload::text as text from invitation_jobs where id=$1",
          [ready.id],
        )
      ).rows[0].text,
      "{}",
    );
    assert.equal(
      (
        await pg.query<{ ok: boolean }>(
          "select use_registration_token('first-withdraw','withdraw') as ok",
        )
      ).rows[0].ok,
      true,
    );
    await pg.query(
      "select transition_tester_secure($1,'removal_confirmed',$2,'unused','unused')",
      [registration.id, admin],
    );
    await pg.query(
      "select use_registration_token('first-withdraw','withdraw')",
    );
    assert.equal(
      (
        await pg.query<{ external_removal_required: boolean }>(
          "select external_removal_required from tester_registrations",
        )
      ).rows[0].external_removal_required,
      false,
    );
    const image = (
      await pg.query<{ result: { id: string } }>(
        "select admin_mutate($1,'add_image',$2,$3) as result",
        [
          admin,
          app,
          JSON.stringify({
            storage_path: `${app}/123.webp`,
            alt_text: "Image",
          }),
        ],
      )
    ).rows[0].result.id;
    await pg.query("select admin_mutate($1,'remove_image',$2,'{}')", [
      admin,
      image,
    ]);
    assert.equal(
      (
        await pg.query(
          "select * from audit_logs where action in ('add_image','remove_image')",
        )
      ).rows.length,
      2,
    );
    assert.equal(
      (await pg.query("select * from storage_deletions")).rows.length,
      1,
    );
    assert.equal(
      (
        await pg.query<{ rows: unknown[] }>(
          "select admin_export($1,$2,true) as rows",
          [admin, app],
        )
      ).rows[0].rows.length,
      1,
    );
    await pg.exec(
      "update registration_tokens set expires_at=now()-interval '1 day'; update tester_registrations set withdrawal_expires=now()-interval '1 day'",
    );
    assert.equal(
      (
        await pg.query<{ ok: boolean }>(
          "select use_registration_token('first-withdraw','withdraw') as ok",
        )
      ).rows[0].ok,
      false,
    );
    for (let i = 0; i < 10; i++)
      await pg.query("select consume_quota('account-a',10,300)");
    assert.equal(
      (
        await pg.query<{ allowed: boolean }>(
          "select consume_quota('account-a',10,300) as allowed",
        )
      ).rows[0].allowed,
      false,
    );
    assert.equal(
      (
        await pg.query<{ allowed: boolean }>(
          "select consume_quota('account-b',10,300) as allowed",
        )
      ).rows[0].allowed,
      true,
    );
    await pg.exec(
      "update rate_limits set window_start=now()-interval '301 seconds'",
    );
    assert.equal(
      (
        await pg.query<{ allowed: boolean }>(
          "select consume_quota('account-a',10,300) as allowed",
        )
      ).rows[0].allowed,
      true,
    );
    await pg.exec(
      "update tester_registrations set created_at=now()-interval '366 days'",
    );
    await pg.query("select maintain_privacy()");
    assert.equal(
      (await pg.query("select * from tester_registrations")).rows.length,
      0,
    );
    await pg.query(
      "insert into tester_registrations(app_id,email,consent_version,withdrawal_hash) select $1,'audit-'||n||'@example.test','test',gen_random_uuid()::text from generate_series(1,1005) n",
      [app],
    );
    const fullCounts = await pg.query<{
      value: { registrations: number; per_app: Record<string, number> };
    }>("select admin_overview($1) as value", [admin]);
    assert.equal(fullCounts.rows[0].value.registrations, 1005);
    assert.equal(fullCounts.rows[0].value.per_app[app], 1005);
    await pg.query("delete from admin_users where user_id=$1", [admin]);
    await assert.rejects(
      pg.query("select admin_overview($1)", [admin]),
      /Unauthorized/,
    );
    await assert.rejects(
      pg.query("select admin_mutate($1,'save_app',null,$2)", [
        admin,
        JSON.stringify(value),
      ]),
      /Unauthorized/,
    );
  } finally {
    await pg.close();
  }
});
