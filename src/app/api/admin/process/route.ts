import { admin } from "@/lib/supabase";
import { siteUrl } from "@/lib/security";
import { processEmails } from "@/lib/email-worker";
export const maxDuration = 180;
export async function POST(request: Request) {
  try {
    await admin();
  } catch {
    return new Response(null, {
      status: 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  if (request.headers.get("origin") !== siteUrl())
    return Response.json({ message: "Invalid origin." }, { status: 403 });
  try {
    return Response.json(await processEmails());
  } catch {
    return Response.json(
      {
        message:
          "Email processing unavailable. Check database and sender configuration.",
      },
      { status: 503 },
    );
  }
}
