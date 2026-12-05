import { z } from "zod";
import { admin, db } from "@/lib/supabase";
import { csvEmails } from "@/lib/domain";
const cell = (value: string) =>
  '"' +
  (/^[=+\-@\t\r]/.test(value) ? "'" : "") +
  value.replaceAll('"', '""') +
  '"';
export async function GET(request: Request) {
  let user;
  try {
    user = await admin();
  } catch {
    return new Response(null, {
      status: 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  const url = new URL(request.url),
    app = url.searchParams.get("app"),
    full = url.searchParams.get("format") === "registrations";
  if (!app || !z.uuid().safeParse(app).success)
    return Response.json({ message: "Choose a valid app." }, { status: 400 });
  const { data: target } = await db()
    .from("apps")
    .select("id")
    .eq("id", app)
    .single();
  if (!target)
    return Response.json({ message: "App not found." }, { status: 404 });
  const { data, error } = await db().rpc("admin_export", {
    p_admin: user.id,
    p_app: app,
    p_full: full,
  });
  if (error)
    return Response.json({ message: "Export failed." }, { status: 503 });
  const rows = data as { email: string; status: string; created_at: string }[];
  const csv = full
    ? [
        "Email,Status,Registered at",
        ...rows.map((r) =>
          [r.email, r.status, new Date(r.created_at).toISOString()]
            .map(cell)
            .join(","),
        ),
      ].join("\r\n")
    : csvEmails(rows.map((r) => r.email));
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${full ? "registrations" : "google-play-testers"}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
