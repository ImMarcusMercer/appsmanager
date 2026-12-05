import { session } from "@/lib/supabase";
import { NextResponse } from "next/server";
import { siteUrl } from "@/lib/security";
import { localMode } from "@/lib/local-database";
export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get("code");
  if (code && !localMode()) {
    const { error } = await (await session()).auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL("/account", siteUrl()));
  }
  return NextResponse.redirect(new URL("/sign-in", siteUrl()));
}
