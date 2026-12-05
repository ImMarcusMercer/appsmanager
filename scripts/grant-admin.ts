// Trusted, offline operation: there is intentionally no HTTP role-grant endpoint.
import { z } from "zod";
import { localDatabase, localMode } from "../src/lib/local-database";
async function main() {
  const email = z.email().parse(process.argv[2]).toLowerCase();
  if (!localMode())
    throw new Error(
      "Use trusted Supabase SQL to provision production administrators.",
    );
  try {
    await fetch("http://localhost:3000", { signal: AbortSignal.timeout(1500) });
    throw new Error(
      "Stop the local server before running admin:grant, then restart it afterward.",
    );
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Stop "))
      throw error;
  }
  const pg = await localDatabase();
  try {
    await pg.transaction(async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        "select id from auth.users where email=$1",
        [email],
      );
      if (!rows[0]) throw new Error("Create this account using Sign up first.");
      await tx.query(
        "insert into admin_users(user_id) values($1) on conflict do nothing",
        [rows[0].id],
      );
      await tx.query(
        "insert into audit_logs(administrator_id,action,target_id) values($1,'grant_admin_offline',$1)",
        [rows[0].id],
      );
    });
    console.log("Administrator role granted. Restart FIND and sign in.");
  } finally {
    await pg.close();
  }
}
main().catch((error) => {
  console.error(
    error instanceof Error ? error.message : "Role provisioning failed.",
  );
  process.exitCode = 1;
});
