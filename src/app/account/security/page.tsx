import { notFound, redirect } from "next/navigation";
import { identity } from "@/lib/supabase";
import { MfaForm } from "@/components/mfa-form";
import { localMode } from "@/lib/local-database";
export const metadata = {
  title: "Verify access",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};
export default async function Security() {
  const user = await identity();
  if (!user || user.role !== "admin") notFound();
  if (localMode()) redirect("/admin");
  return (
    <section className="page-wrap login-box">
      <h1>Verify admin access</h1>
      <p>
        Use an authenticator app to unlock administrative access for 15 minutes.
      </p>
      <MfaForm />
    </section>
  );
}
