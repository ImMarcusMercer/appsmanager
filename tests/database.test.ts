import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("database enforces registration lifecycle, private access, queue leases and cancellation", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(`create role anon; create role authenticated; create role service_role bypassrls;
   create schema auth; create table auth.users(id uuid primary key);
   grant usage on schema public to anon,authenticated,service_role;`);
    const migration = await readFile(
      "supabase/migrations/001_portal.sql",
      "utf8",
    );
    // Supabase provides pgcrypto; PGlite has core gen_random_uuid but no pgcrypto bundle.
    await pg.exec(
      migration.replace("create extension if not exists pgcrypto;", ""),
    );
    await pg.exec(await readFile("supabase/migrations/002_find.sql", "utf8"));
    const app = "11111111-1111-4111-8111-111111111111",
      admin = "22222222-2222-4222-8222-222222222222";
    await pg.query(`insert into auth.users values($1);`, [admin]);
    await pg.query(`insert into admin_users values($1);`, [admin]);
    await pg.query(
      `insert into apps(id,slug,name,summary,description,category,status,published,registration_enabled) values($1,'sos','SOS','A strategy game','Description','Strategy','Closed Testing',true,true)`,
      [app],
    );
    await pg.query(
      `insert into apps(slug,name,summary,description,category,status) values('draft','Draft','Draft','Draft','Tools','Coming Soon')`,
    );
    await pg.exec("set role anon");
    assert.equal((await pg.query("select * from apps")).rows.length, 1);
    await assert.rejects(
      pg.query("select * from tester_registrations"),
      /permission denied/,
    );
    await assert.rejects(
      pg.query(`select consume_rate_limit('x')`),
      /permission denied/,
    );
    await assert.rejects(
      pg.query(`insert into admin_users values($1)`, [admin]),
      /permission denied/,
    );
    await pg.exec("reset role; set role authenticated");
    await assert.rejects(
      pg.query("select * from invitation_jobs"),
      /permission denied/,
    );
    await assert.rejects(
      pg.query("select * from email_templates"),
      /permission denied/,
    );
    await assert.rejects(
      pg.query(
        `insert into app_assets(app_id,storage_path) values($1,'fake.png')`,
        [app],
      ),
      /permission denied/,
    );
    await assert.rejects(
      pg.query(`update apps set published=true`),
      /permission denied/,
    );
    await pg.exec("reset role; set role service_role");
    const register = () =>
      pg.query("select register_tester($1,$2,$3,$4,$5)", [
        app,
        "Person@Example.com",
        "verify-hash",
        "withdraw-hash",
        JSON.stringify({
          verificationUrl: "https://example.com/verify",
          withdrawalUrl: "https://example.com/withdraw",
        }),
      ]);
    await register();
    await register();
    assert.equal(
      (await pg.query("select * from tester_registrations")).rows.length,
      1,
    );
    assert.equal(
      (await pg.query("select * from invitation_jobs")).rows.length,
      1,
    );
    const r = (
      await pg.query<{ id: string }>("select id from tester_registrations")
    ).rows[0];
    await assert.rejects(
      pg.query(`select transition_tester($1,'approved',$2)`, [r.id, admin]),
      /Invalid status transition/,
    );
    assert.equal(
      (
        await pg.query<{ ok: boolean }>(
          `select use_registration_token('verify-hash','verify') as ok`,
        )
      ).rows[0].ok,
      true,
    );
    assert.equal(
      (
        await pg.query<{ ok: boolean }>(
          `select use_registration_token('verify-hash','verify') as ok`,
        )
      ).rows[0].ok,
      false,
    );
    await pg.query(`select transition_tester($1,'approved',$2)`, [r.id, admin]);
    await assert.rejects(
      pg.query(`select transition_tester($1,'added',$2)`, [r.id, admin]),
      /Configure the Google Play/,
    );
    assert.equal(
      (
        await pg.query<{ status: string }>(
          "select status from tester_registrations",
        )
      ).rows[0].status,
      "approved",
    );
    await pg.query(
      `insert into app_testing_config values($1,'https://play.google.com/apps/testing/com.example.app')`,
      [app],
    );
    await pg.query(`select transition_tester($1,'added',$2)`, [r.id, admin]);
    assert.equal(
      (await pg.query("select * from invitation_jobs")).rows.length,
      2,
    );
    const first = await pg.query<{
      id: string;
      kind: string;
      lease_token: string;
    }>("select * from claim_email_jobs()");
    assert.equal(first.rows.length, 2);
    assert.ok(first.rows[0].lease_token);
    assert.equal(
      (await pg.query("select * from claim_email_jobs()")).rows.length,
      0,
    );
    const verification = first.rows.find((j) => j.kind === "verification")!;
    assert.equal(
      (
        await pg.query<{ ok: boolean }>(
          `select finish_email_job($1,gen_random_uuid(),'provider-1') as ok`,
          [verification.id],
        )
      ).rows[0].ok,
      false,
    );
    assert.equal(
      (
        await pg.query<{ ok: boolean }>(
          `select finish_email_job($1,$2,'provider-1') as ok`,
          [verification.id, verification.lease_token],
        )
      ).rows[0].ok,
      true,
    );
    await pg.query(`select use_registration_token('withdraw-hash','withdraw')`);
    assert.equal(
      (
        await pg.query<{ status: string; external_removal_required: boolean }>(
          "select * from tester_registrations",
        )
      ).rows[0].status,
      "withdrawn",
    );
    assert.equal(
      (
        await pg.query<{ external_removal_required: boolean }>(
          "select * from tester_registrations",
        )
      ).rows[0].external_removal_required,
      true,
    );
    assert.equal(
      (await pg.query(`select * from invitation_jobs where status='cancelled'`))
        .rows.length,
      1,
    );
    const invitation = first.rows.find((j) => j.kind === "invitation")!;
    assert.equal(
      (
        await pg.query<{ ok: boolean }>(
          `select finish_email_job($1,$2,'provider-late') as ok`,
          [invitation.id, invitation.lease_token],
        )
      ).rows[0].ok,
      false,
    );
    assert.equal(
      (await pg.query(`select * from claim_email_jobs()`)).rows.length,
      0,
    );
    await pg.query(`select transition_tester($1,'removal_confirmed',$2)`, [
      r.id,
      admin,
    ]);
    assert.equal(
      (
        await pg.query<{ external_removal_required: boolean }>(
          "select * from tester_registrations",
        )
      ).rows[0].external_removal_required,
      false,
    );
    // Expired verification can be replaced; abandoned leases recover with a new token.
    await pg.query("select register_tester($1,$2,$3,$4,$5)", [
      app,
      "second@example.com",
      "verify-2",
      "withdraw-2",
      JSON.stringify({ withdrawalUrl: "https://example.com/withdraw2" }),
    ]);
    await pg.query(
      `update tester_registrations set verification_expires=now()-interval '1 hour' where email='second@example.com'`,
    );
    await pg.query("select register_tester($1,$2,$3,$4,$5)", [
      app,
      "second@example.com",
      "verify-3",
      "withdraw-3",
      JSON.stringify({ withdrawalUrl: "https://example.com/withdraw3" }),
    ]);
    assert.equal(
      (
        await pg.query<{ ok: boolean }>(
          `select use_registration_token('verify-2','verify') as ok`,
        )
      ).rows[0].ok,
      false,
    );
    const claim = (
      await pg.query<{ id: string; lease_token: string }>(
        `select * from claim_email_jobs()`,
      )
    ).rows[0];
    await pg.query(
      `update invitation_jobs set claimed_at=now()-interval '6 minutes' where id=$1`,
      [claim.id],
    );
    const reclaimed = (
      await pg.query<{ id: string; lease_token: string }>(
        `select * from claim_email_jobs()`,
      )
    ).rows[0];
    assert.equal(reclaimed.id, claim.id);
    assert.notEqual(reclaimed.lease_token, claim.lease_token);
    await pg.query(
      `update invitation_jobs set claimed_at=now()-interval '6 minutes',first_attempt_at=now()-interval '24 hours' where id=$1`,
      [claim.id],
    );
    assert.equal(
      (await pg.query(`select * from claim_email_jobs()`)).rows.length,
      0,
    );
    assert.equal(
      (
        await pg.query<{ status: string }>(
          `select status from invitation_jobs where id=$1`,
          [claim.id],
        )
      ).rows[0].status,
      "failed",
    );
    // Completion commits provider acceptance and invited status together, with the current withdrawal link.
    await pg.query(`select use_registration_token('verify-3','verify')`);
    const second = (
      await pg.query<{ id: string }>(
        `select id from tester_registrations where email='second@example.com'`,
      )
    ).rows[0];
    await pg.query(`select transition_tester($1,'approved',$2)`, [
      second.id,
      admin,
    ]);
    await pg.query(`select transition_tester($1,'added',$2)`, [
      second.id,
      admin,
    ]);
    const ready = (
      await pg.query<{
        id: string;
        lease_token: string;
        payload: { withdrawalUrl: string };
      }>("select * from claim_email_jobs()")
    ).rows[0];
    assert.equal(ready.payload.withdrawalUrl, "https://example.com/withdraw3");
    await pg.query(`select finish_email_job($1,$2,'provider-final')`, [
      ready.id,
      ready.lease_token,
    ]);
    assert.equal(
      (
        await pg.query<{ status: string }>(
          `select status from tester_registrations where id=$1`,
          [second.id],
        )
      ).rows[0].status,
      "invited",
    );
    for (let i = 0; i < 10; i++)
      assert.equal(
        (
          await pg.query<{ ok: boolean }>(
            `select consume_rate_limit('ip') as ok`,
          )
        ).rows[0].ok,
        true,
      );
    assert.equal(
      (await pg.query<{ ok: boolean }>(`select consume_rate_limit('ip') as ok`))
        .rows[0].ok,
      false,
    );
    await pg.query("delete from admin_users where user_id=$1", [admin]);
    await assert.rejects(
      pg.query("select transition_tester($1,'rejected',$2)", [
        second.id,
        admin,
      ]),
      /Unauthorized/,
    );
  } finally {
    await pg.close();
  }
});
