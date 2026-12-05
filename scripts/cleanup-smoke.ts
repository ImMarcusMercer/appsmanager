import { readFile, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { localDatabase } from "../src/lib/local-database";
async function main() {
  try {
    await fetch("http://localhost:3000", { signal: AbortSignal.timeout(1000) });
    throw new Error("Stop the local server before cleaning test fixtures.");
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("Stop ")) throw e;
  }
  const fixtures: { email: string; slug: string }[] = [];
  try {
    const fixture = JSON.parse(
      await readFile(".data/smoke-fixture.json", "utf8"),
    );
    if (fixture) fixtures.push(fixture);
  } catch {}
  try {
    fixtures.push(
      ...(await readFile(".data/smoke-fixtures.jsonl", "utf8"))
        .trim()
        .split("\n")
        .filter(Boolean)
        .map((v) => JSON.parse(v)),
    );
  } catch {}
  if (!fixtures.length) {
    console.log("No smoke fixtures.");
    return;
  }
  const pg = await localDatabase();
  try {
    for (const fixture of fixtures) {
      if (
        !/^find-smoke-[a-f0-9]{8}@example\.test$/.test(fixture.email) ||
        !/^smoke-[a-f0-9]{8}$/.test(fixture.slug)
      )
        throw new Error("Invalid fixture identifier.");
      const images = await pg.query<{ storage_path: string }>(
        "select storage_path from app_assets where app_id in (select id from apps where slug=$1)",
        [fixture.slug],
      );
      await pg.transaction(async (tx) => {
        await tx.query(
          "delete from local_outbox where job_id in (select j.id from invitation_jobs j join tester_registrations r on r.id=j.registration_id join apps a on a.id=r.app_id where a.slug=$1)",
          [fixture.slug],
        );
        await tx.query(
          "delete from tester_registrations where app_id in (select id from apps where slug=$1)",
          [fixture.slug],
        );
        await tx.query(
          "delete from app_testing_config where app_id in (select id from apps where slug=$1)",
          [fixture.slug],
        );
        await tx.query(
          "delete from audit_logs where administrator_id in (select id from auth.users where email=$1)",
          [fixture.email],
        );
        await tx.query("delete from apps where slug=$1", [fixture.slug]);
        await tx.query("delete from auth.users where email=$1", [
          fixture.email,
        ]);
      });
      for (const image of images.rows) {
        if (
          /^[a-f0-9-]{36}\/[a-f0-9-]{36}\.(png|jpg|webp)$/.test(
            image.storage_path,
          )
        )
          await unlink(
            path.join(process.cwd(), ".data", "uploads", image.storage_path),
          ).catch(() => {});
      }
    }
    await writeFile(".data/smoke-fixtures.jsonl", "");
    await writeFile(".data/smoke-fixture.json", "null");
    await writeFile(".data/smoke-admin.json", "null");
    console.log(
      "Removed only recorded smoke-test accounts, apps, and their related data.",
    );
  } finally {
    await pg.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
