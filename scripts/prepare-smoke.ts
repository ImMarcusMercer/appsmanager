// Offline fixture setup for the HTTP security tests. Never creates a user-facing default account.
import { localDatabase } from "../src/lib/local-database";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { writeFile, appendFile } from "node:fs/promises";
async function main() {
  try {
    await fetch("http://localhost:3000", { signal: AbortSignal.timeout(1500) });
    throw new Error("Stop the server before preparing smoke fixtures.");
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Stop "))
      throw error;
  }
  const pg = await localDatabase();
  try {
    const suffix = randomUUID().slice(0, 8),
      email = `find-smoke-${suffix}@example.test`,
      password = randomBytes(32).toString("hex"),
      salt = randomBytes(16).toString("hex");
    const { rows } = await pg.query<{ id: string }>(
      "insert into auth.users(email,password_hash) values($1,$2) returning id",
      [email, `${salt}:${scryptSync(password, salt, 64).toString("hex")}`],
    );
    await pg.query("insert into admin_users(user_id) values($1)", [rows[0].id]);
    await writeFile(
      ".data/smoke-admin.json",
      JSON.stringify({ email, password }),
    );
    await appendFile(
      ".data/smoke-fixtures.jsonl",
      JSON.stringify({ email, slug: `smoke-${suffix}` }) + "\n",
    );
    console.log(
      "Prepared temporary admin fixture. Start the server, then run test:smoke.",
    );
  } finally {
    await pg.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
