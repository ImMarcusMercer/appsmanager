import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { appCover, appLogo, appPreviews } from "../src/lib/app-media";
import type { AppRecord, AppAsset } from "../src/lib/domain";

test("previews take cover priority, logo is the fallback and stays separate from the gallery", () => {
  const logo = { id: "logo", kind: "logo" } as AppAsset;
  const preview = { id: "preview", kind: "preview" } as AppAsset;
  const app = { images: [preview, logo] } as AppRecord;
  assert.equal(appLogo(app), logo);
  assert.equal(appCover(app), preview);
  assert.deepEqual(appPreviews(app), [preview]);
  assert.equal(appCover({ ...app, images: [logo] }), logo);
  assert.equal(appLogo({ ...app, images: [preview] }), undefined);
  assert.equal(appCover({ ...app, images: [] }), undefined);
});

test("media migration preserves old logos and makes authorized logo replacement atomic", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(
      "create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key);",
    );
    for (const name of [
      "001_portal.sql",
      "002_find.sql",
      "004_security.sql",
      "005_privacy_delete.sql",
      "006_admin_overview.sql",
      "008_least_privilege.sql",
    ])
      await pg.exec(
        (await readFile(`supabase/migrations/${name}`, "utf8")).replace(
          "create extension if not exists pgcrypto;",
          "",
        ),
      );
    const app = randomUUID(),
      admin = randomUUID(),
      member = randomUUID(),
      oldLogo = randomUUID(),
      oldPreview = randomUUID();
    await pg.query("insert into auth.users values($1),($2)", [admin, member]);
    await pg.query("insert into admin_users values($1)", [admin]);
    await pg.query(
      "insert into apps(id,slug,name,summary,description,category,status) values($1,'media','Media','Media summary','Media description','Tools','Closed Testing')",
      [app],
    );
    const path = (id: string) => `${app}/${id}.webp`;
    await pg.query(
      "insert into app_assets(id,app_id,storage_path,display_order) values($1,$3,$4,0),($2,$3,$5,1)",
      [oldLogo, oldPreview, app, path(oldLogo), path(oldPreview)],
    );
    await pg.exec(
      await readFile("supabase/migrations/009_app_media_roles.sql", "utf8"),
    );
    assert.deepEqual(
      (await pg.query("select id,kind from app_assets order by display_order"))
        .rows,
      [
        { id: oldLogo, kind: "logo" },
        { id: oldPreview, kind: "preview" },
      ],
    );
    const upload = (who: string, kind: string, id = randomUUID()) =>
      pg.query("select admin_add_asset($1,$2,$3,'Description',$4)", [
        who,
        app,
        path(id),
        kind,
      ]);
    for (const role of ["anon", "authenticated"]) {
      await pg.exec(`set role ${role}`);
      await assert.rejects(upload(admin, "logo"), /permission denied/);
      await pg.exec("reset role");
    }
    await assert.rejects(upload(member, "logo"), /Unauthorized/);
    await assert.rejects(upload(admin, "invalid"), /Invalid asset/);
    await pg.exec("set role service_role");
    await upload(admin, "logo");
    await upload(admin, "preview");
    await pg.exec("reset role");
    assert.equal(
      (await pg.query("select id from app_assets where kind='logo'")).rows
        .length,
      1,
    );
    assert.equal(
      (await pg.query("select id from app_assets where kind='preview'")).rows
        .length,
      2,
    );
    assert.deepEqual(
      (await pg.query("select storage_path from storage_deletions")).rows,
      [{ storage_path: path(oldLogo) }],
    );
    const before = (
      await pg.query("select id from app_assets where kind='logo'")
    ).rows;
    await pg.exec(
      "create function fail_asset_audit() returns trigger language plpgsql as $$ begin raise exception 'Audit unavailable'; end $$; create trigger fail_asset_audit before insert on audit_logs for each row execute function fail_asset_audit();",
    );
    await assert.rejects(upload(admin, "logo"), /Audit unavailable/);
    assert.deepEqual(
      (await pg.query("select id from app_assets where kind='logo'")).rows,
      before,
    );
    assert.equal(
      (await pg.query("select id from storage_deletions")).rows.length,
      1,
    );
    await pg.exec("drop trigger fail_asset_audit on audit_logs");
    await pg.query("delete from admin_users where user_id=$1", [admin]);
    await assert.rejects(upload(admin, "logo"), /Unauthorized/);
  } finally {
    await pg.close();
  }
});
