import "server-only";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { privilegedAssurance } from "./security-policy";
import { localClient, localMode } from "./local-database";
import { localSession } from "./local-auth";
export const configured = () =>
  localMode() ||
  Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY &&
    process.env.SUPABASE_SECRET_KEY,
  );
export function db() {
  if (localMode())
    return localClient as unknown as ReturnType<typeof createClient>;
  if (!configured()) throw new Error("Database is not configured.");
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
export async function session() {
  if (localMode())
    return (await localSession()) as unknown as ReturnType<
      typeof createServerClient
    >;
  const jar = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookieOptions: {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
      },
      cookies: {
        getAll: () => jar.getAll(),
        setAll: (values) => {
          try {
            values.forEach(({ name, value, options }) =>
              jar.set(name, value, options),
            );
          } catch {
            /* Proxy refreshes cookies for server components. */
          }
        },
      },
    },
  );
}
export async function admin() {
  if (!configured()) throw new Error("Configure Supabase before signing in.");
  const client = await session();
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (error || !user) throw new Error("Administrator sign-in required.");
  const { data: role, error: roleError } = await db()
    .from("admin_users")
    .select("user_id")
    .eq("user_id", user.id)
    .single();
  if (roleError || !role) throw new Error("Access denied.");
  if (!localMode()) {
    const { data: claims, error: claimsError } = await client.auth.getClaims();
    if (claimsError || !privilegedAssurance(claims?.claims ?? null))
      throw new Error("Recent multi-factor authentication required.");
  }
  return user;
}
export async function identity() {
  if (!configured()) return null;
  const {
    data: { user },
    error,
  } = await (await session()).auth.getUser();
  if (error || !user) return null;
  const { data: role, error: roleError } = await db()
    .from("admin_users")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (roleError) throw new Error("Unable to verify account role.");
  let adminReady = Boolean(role) && localMode();
  if (role && !localMode()) {
    const { data: claims, error: claimsError } = await (
      await session()
    ).auth.getClaims();
    adminReady = !claimsError && privilegedAssurance(claims?.claims ?? null);
  }
  return {
    id: user.id,
    email: user.email,
    emailVerified: Boolean(user.email_confirmed_at),
    role: role ? ("admin" as const) : ("member" as const),
    adminReady,
  };
}
export async function requireAdminPage() {
  // Repeat in each page before private queries: layouts can render concurrently.
  let user;
  try {
    user = await identity();
  } catch {
    notFound();
  }
  if (!user || user.role !== "admin") notFound();
  if (!user.adminReady) redirect("/account/security");
  return user;
}
