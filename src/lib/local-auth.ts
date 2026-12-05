import "server-only";
import { cookies } from "next/headers";
import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { localDatabase } from "./local-database";
const derive = promisify(scrypt);
const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const cookieName = "find_session";
export async function localSession() {
  const jar = await cookies();
  async function setSession(id: string) {
    const pg = await localDatabase(),
      value = randomBytes(32).toString("hex");
    const old = jar.get(cookieName)?.value;
    if (old)
      await pg.query("delete from local_sessions where token_hash=$1", [
        digest(old),
      ]);
    await pg.query("delete from local_sessions where expires_at<now()");
    await pg.query(
      "insert into local_sessions values($1,$2,now()+interval '7 days')",
      [digest(value), id],
    );
    jar.set(cookieName, value, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NEXT_PUBLIC_SITE_URL?.startsWith("https://") ?? false,
      path: "/",
      maxAge: 604800,
    });
  }
  return {
    auth: {
      async getUser() {
        const value = jar.get(cookieName)?.value;
        if (!value) return { data: { user: null }, error: null };
        const pg = await localDatabase();
        const { rows } = await pg.query<{ id: string; email: string }>(
          `select u.id,u.email from auth.users u join local_sessions s on s.user_id=u.id where s.token_hash=$1 and s.expires_at>now()`,
          [digest(value)],
        );
        return { data: { user: rows[0] ?? null }, error: null };
      },
      async signInWithPassword({
        email,
        password,
      }: {
        email: string;
        password: string;
      }) {
        const pg = await localDatabase();
        const { rows } = await pg.query<{ id: string; password_hash: string }>(
          "select id,password_hash from auth.users where email=$1",
          [email.trim().toLowerCase()],
        );
        const [salt, expected] = (
          rows[0]?.password_hash ??
          "00000000000000000000000000000000:" + "00".repeat(64)
        ).split(":");
        const actual = (await derive(password, salt, 64)) as Buffer;
        if (!rows[0] || !timingSafeEqual(actual, Buffer.from(expected, "hex")))
          return { error: { message: "Invalid credentials" } };
        await setSession(rows[0].id);
        return { error: null };
      },
      async signUp({ email, password }: { email: string; password: string }) {
        const pg = await localDatabase(),
          salt = randomBytes(16).toString("hex");
        const passwordHash = `${salt}:${((await derive(password, salt, 64)) as Buffer).toString("hex")}`;
        try {
          const { rows } = await pg.query<{ id: string }>(
            "insert into auth.users(email,password_hash) values($1,$2) returning id",
            [email.trim().toLowerCase(), passwordHash],
          );
          await setSession(rows[0].id);
          return { data: { session: true }, error: null };
        } catch {
          return {
            data: { session: null },
            error: { message: "Unable to create account" },
          };
        }
      },
      async signOut() {
        const value = jar.get(cookieName)?.value;
        if (value)
          await (
            await localDatabase()
          ).query("delete from local_sessions where token_hash=$1", [
            digest(value),
          ]);
        jar.delete(cookieName);
        return { error: null };
      },
    },
  };
}
