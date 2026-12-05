import { matchesSecret } from "@/lib/security-policy";
import { maintainPrivacy } from "@/lib/privacy";
export const maxDuration = 60;
export async function GET(request: Request) {
  const expected = process.env.CRON_SECRET
    ? `Bearer ${process.env.CRON_SECRET}`
    : "";
  if (!matchesSecret(request.headers.get("authorization") ?? "", expected))
    return new Response(null, { status: 401 });
  try {
    await maintainPrivacy();
    return Response.json({ ok: true });
  } catch {
    return Response.json({ message: "Maintenance failed." }, { status: 503 });
  }
}
