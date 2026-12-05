import Link from "next/link";
import { notFound } from "next/navigation";
import { useToken } from "@/app/actions";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Your registration",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};
export default async function Registration({
  params,
  searchParams,
}: {
  params: Promise<{ action: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { action } = await params;
  const { token } = await searchParams;
  const messages: Record<string, [string, string]> = {
    verified: [
      "You’re on the list.",
      "Your email is verified. We’ll review your application and invite you when testing access is ready.",
    ],
    withdrawn: [
      "You’ve withdrawn.",
      "Pending emails have been cancelled. If access was already granted, the developer will process removal from Google Play.",
    ],
    invalid: [
      "This link is unavailable.",
      "It may have expired or already been used. Submit the app registration form again to request a fresh verification email, or reply to your registration email for help.",
    ],
  };
  if (action === "verify" || action === "withdraw")
    return (
      <section className="page-wrap prose">
        <h1>
          {action === "verify"
            ? "Confirm your email."
            : "Withdraw from testing?"}
        </h1>
        <p>
          {action === "verify"
            ? "Confirm to submit your application for review."
            : "This cancels pending testing emails and requests removal of your testing access."}
        </p>
        <form action={useToken}>
          <input type="hidden" name="token" value={token ?? ""} />
          <input type="hidden" name="action" value={action} />
          <button className="button primary">
            {action === "verify"
              ? "Confirm registration"
              : "Confirm withdrawal"}
          </button>
        </form>
      </section>
    );
  if (!messages[action]) notFound();
  return (
    <section className="page-wrap prose">
      <h1>{messages[action][0]}</h1>
      <p>{messages[action][1]}</p>
      <Link className="text-link" href="/apps">
        Explore the apps →
      </Link>
    </section>
  );
}
