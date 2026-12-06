// Persistent development backend. Never enabled on Vercel or by default in production.
import { PGlite } from "@electric-sql/pglite";
import { readFile, mkdir } from "node:fs/promises";
import path from "node:path";
export const localMode = () =>
  !process.env.VERCEL &&
  !process.env.NEXT_PUBLIC_SUPABASE_URL &&
  process.env.NODE_ENV !== "production";
const globalDb = globalThis as unknown as {
  findDb?: Promise<PGlite>;
  findMaintenance?: ReturnType<typeof setInterval>;
};
export function localDatabase() {
  if (!localMode()) throw new Error("Local database is disabled.");
  return (globalDb.findDb ??= (async () => {
    await mkdir(path.join(process.cwd(), ".data"), { recursive: true });
    const pg = new PGlite(path.join(process.cwd(), ".data", "find"));
    await pg.waitReady;
    await pg.exec(
      `create table if not exists public.local_outbox(id uuid primary key default gen_random_uuid(), job_id uuid unique not null, message jsonb not null, created_at timestamptz not null default now());`,
    );
    await pg.exec(
      `create table if not exists public.local_migrations(name text primary key);`,
    );
    for (const name of [
      "001_portal.sql",
      "002_find.sql",
      "004_security.sql",
      "005_privacy_delete.sql",
      "006_admin_overview.sql",
      "008_least_privilege.sql",
      "009_app_media_roles.sql",
    ]) {
      if (
        (
          await pg.query(
            "select name from public.local_migrations where name=$1",
            [name],
          )
        ).rows.length
      )
        continue;
      await pg.transaction(async (tx) => {
        if (name === "001_portal.sql")
          await tx.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth;
          create table auth.users(id uuid primary key default gen_random_uuid(),email text unique not null,password_hash text not null,created_at timestamptz not null default now());
          create table public.local_sessions(token_hash text primary key,user_id uuid references auth.users(id) on delete cascade,expires_at timestamptz not null);`);
        const sql = await readFile(
          path.join(process.cwd(), "supabase", "migrations", name),
          "utf8",
        );
        await tx.exec(
          sql.replace("create extension if not exists pgcrypto;", ""),
        );
        await tx.query("insert into public.local_migrations values($1)", [
          name,
        ]);
      });
    }
    if (
      !(
        await pg.query(
          "select name from local_migrations where name='find-test-seed'",
        )
      ).rows.length
    ) {
      await pg.transaction(async (tx) => {
        await tx.exec(
          await readFile(
            path.join(process.cwd(), "supabase", "seed.sql"),
            "utf8",
          ),
        );
        await tx.query("insert into local_migrations values('find-test-seed')");
      });
    }
    const maintenance = async () => {
      await pg.query("select maintain_privacy()");
      await pg.query(
        "delete from local_outbox where created_at<now()-interval '7 days' or job_id not in (select id from invitation_jobs)",
      );
    };
    await maintenance();
    globalDb.findMaintenance ??= setInterval(
      () => {
        maintenance().catch(() =>
          console.error("Local privacy maintenance failed."),
        );
      },
      60 * 60 * 1000,
    ).unref();
    return pg;
  })());
}
type Row = Record<string, unknown>;
const identifier = (name: string) => {
  if (!/^[a-z_][a-z_0-9]*$/.test(name)) throw new Error("Invalid identifier");
  return '"' + name + '"';
};
class LocalQuery {
  private fields = "*";
  private operation = "select";
  private values: Row = {};
  private filters: { column: string; value: unknown; op: string }[] = [];
  private sort?: { column: string; ascending: boolean };
  private count = 1000;
  private offset = 0;
  private one = false;
  constructor(private table: string) {}
  select(fields = "*") {
    this.fields = fields;
    return this;
  }
  insert(values: Row) {
    this.operation = "insert";
    this.values = values;
    return this;
  }
  update(values: Row) {
    this.operation = "update";
    this.values = values;
    return this;
  }
  upsert(values: Row) {
    this.operation = "upsert";
    this.values = values;
    return this;
  }
  delete() {
    this.operation = "delete";
    return this;
  }
  eq(column: string, value: unknown) {
    this.filters.push({ column, value, op: "=" });
    return this;
  }
  in(column: string, value: unknown[]) {
    this.filters.push({ column, value, op: "in" });
    return this;
  }
  order(column: string, options?: { ascending?: boolean }) {
    this.sort = { column, ascending: options?.ascending !== false };
    return this;
  }
  limit(count: number) {
    this.count = count;
    return this;
  }
  range(from: number, to: number) {
    this.offset = from;
    this.count = to - from + 1;
    return this;
  }
  single() {
    this.one = true;
    return this;
  }
  maybeSingle() {
    this.one = true;
    return this;
  }
  private async execute() {
    try {
      const pg = await localDatabase(),
        params: unknown[] = [];
      const bind = (value: unknown) => {
        params.push(
          typeof value === "object" && value !== null && !Array.isArray(value)
            ? JSON.stringify(value)
            : value,
        );
        return "$" + params.length;
      };
      const fields =
        this.fields === "*"
          ? "*"
          : this.fields.split(",").map(identifier).join(",");
      const keys = Object.keys(this.values),
        table = identifier(this.table);
      let sql = "";
      if (this.operation === "select") sql = `select ${fields} from ${table}`;
      if (this.operation === "insert" || this.operation === "upsert") {
        sql = `insert into ${table} (${keys.map(identifier).join(",")}) values (${keys.map((k) => bind(this.values[k])).join(",")})`;
        if (this.operation === "upsert") {
          const conflict =
            this.table === "email_templates"
              ? ["app_id", "kind"]
              : this.table === "app_testing_config"
                ? ["app_id"]
                : ["id"];
          sql += ` on conflict (${conflict.map(identifier).join(",")}) do update set ${keys
            .filter((k) => !conflict.includes(k))
            .map((k) => `${identifier(k)}=excluded.${identifier(k)}`)
            .join(",")}`;
        }
      }
      if (this.operation === "update")
        sql = `update ${table} set ${keys.map((k) => `${identifier(k)}=${bind(this.values[k])}`).join(",")}`;
      if (this.operation === "delete") sql = `delete from ${table}`;
      if (this.filters.length)
        sql +=
          " where " +
          this.filters
            .map((f) =>
              f.op === "in"
                ? `${identifier(f.column)} in (${(f.value as unknown[]).map(bind).join(",")})`
                : `${identifier(f.column)}=${bind(f.value)}`,
            )
            .join(" and ");
      if (this.operation === "select") {
        if (this.sort)
          sql += ` order by ${identifier(this.sort.column)} ${this.sort.ascending ? "asc" : "desc"}`;
        sql += ` limit ${bind(this.count)} offset ${bind(this.offset)}`;
      } else sql += ` returning ${fields}`;
      const result = await pg.query(sql, params);
      return {
        data: this.one ? (result.rows[0] ?? null) : result.rows,
        error: null,
      };
    } catch (e) {
      return {
        data: null,
        error: { message: e instanceof Error ? e.message : "Database error" },
      };
    }
  }
  then(
    resolve: (value: unknown) => unknown,
    reject?: (error: unknown) => unknown,
  ) {
    return this.execute().then(resolve, reject);
  }
}
const rpcParameters: Record<string, string[]> = {
  consume_rate_limit: ["p_key"],
  register_tester: ["p_app", "p_email", "p_verify", "p_withdraw", "p_payload"],
  use_registration_token: ["p_hash", "p_action"],
  transition_tester: ["p_id", "p_status", "p_admin"],
  claim_email_jobs: [],
  finish_email_job: ["p_job", "p_lease", "p_provider"],
  consume_quota: ["p_key", "p_limit", "p_seconds"],
  admin_mutate: ["p_admin", "p_operation", "p_id", "p_data"],
  admin_add_asset: ["p_admin", "p_app", "p_storage_path", "p_alt", "p_kind"],
  admin_export: ["p_admin", "p_app", "p_full"],
  transition_tester_secure: [
    "p_id",
    "p_status",
    "p_admin",
    "p_withdraw",
    "p_url",
  ],
  maintain_privacy: [],
  admin_delete_registration: ["p_admin", "p_id"],
  admin_overview: ["p_admin"],
};
export const localClient = {
  from: (table: string) => new LocalQuery(table),
  async rpc(name: string, args: Row = {}) {
    try {
      const keys = rpcParameters[name];
      if (!keys) throw new Error("Unsupported function");
      const pg = await localDatabase();
      const set = name === "claim_email_jobs";
      const sql = set
        ? `select * from ${identifier(name)}()`
        : `select ${identifier(name)}(${keys.map((_, i) => "$" + (i + 1)).join(",")})`;
      const { rows } = await pg.query(
        sql,
        keys.map((k) =>
          typeof args[k] === "object" && args[k] !== null
            ? JSON.stringify(args[k])
            : args[k],
        ),
      );
      return { data: set ? rows : (rows[0] as Row)?.[name], error: null };
    } catch (e) {
      return {
        data: null,
        error: { message: e instanceof Error ? e.message : "Database error" },
      };
    }
  },
};
