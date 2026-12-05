import { matchesSecret } from "@/lib/security-policy";
import { processEmails } from "@/lib/email-worker";
export const maxDuration = 180;
export async function GET(request: Request) {
  const expected = process.env.CRON_SECRET
    ? `Bearer ${process.env.CRON_SECRET}`
    : "";
  const actual = request.headers.get("authorization") ?? "";
  if (!matchesSecret(actual, expected))
    return Response.json({ message: "Unauthorized" }, { status: 401 });
  try {
    return Response.json(await processEmails());
  } catch {
    return Response.json(
      { message: "Email processing unavailable." },
      { status: 503 },
    );
  }
}
