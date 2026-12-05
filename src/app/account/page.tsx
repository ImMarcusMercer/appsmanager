import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, Compass, ShieldCheck, Mail, LogOut } from "lucide-react";
import { identity, db } from "@/lib/supabase";
import { apps } from "@/lib/catalog";
import { logout } from "@/app/actions";
import { AppIcon } from "@/components/app-visual";
export const metadata = {
  title: "Your account",
  robots: { index: false, follow: false },
};
export default async function Account() {
  const user = await identity();
  if (!user) redirect("/sign-in");
  const catalog = await apps();
  // Only a verified account email may retrieve its matching registration records.
  let registrations: { id: string; app_id: string; status: string }[] = [];
  if (user.emailVerified && user.email) {
    const { data, error } = await db()
      .from("tester_registrations")
      .select("id,app_id,status")
      .eq("normalized_email", user.email.trim().toLowerCase())
      .in("status", [
        "pending",
        "approved",
        "added",
        "invited",
        "withdrawn",
        "rejected",
      ])
      .limit(100);
    if (error) throw new Error("Unable to load your registrations.");
    registrations = data;
  }
  const visible = registrations.flatMap((r) => {
    const app = catalog.find((a) => a.id === r.app_id);
    return app ? [{ ...r, app }] : [];
  });
  return (
    <section className="page-wrap account-center">
      <div className="account-heading">
        <div>
          <h1>My account</h1>
        </div>
        <Link className="button secondary" href="/apps">
          Discover apps
          <ArrowUpRight size={18} />
        </Link>
      </div>
      <div className="account-grid">
        <aside className="profile-panel">
          <span className="avatar large-avatar">
            {user.email?.slice(0, 1).toUpperCase() ?? "F"}
          </span>
          <span className="mono">YOUR ACCOUNT</span>
          <h2>{user.email}</h2>
          <span className="badge">{user.role}</span>
          <div className="profile-divider" />
          <div className="profile-fact">
            <Mail size={18} />
            <span>
              Email address
              <strong>
                {user.emailVerified ? "Verified" : "Sign-in email"}
              </strong>
            </span>
          </div>
          <div className="profile-fact">
            <ShieldCheck size={18} />
            <span>
              Account access
              <strong>
                {user.role === "admin" ? "Administrator" : "Community member"}
              </strong>
            </span>
          </div>
          <form action={logout}>
            <button className="profile-signout">
              <LogOut size={17} />
              Sign out
            </button>
          </form>
        </aside>
        <div className="account-content">
          <section className="account-apps panel">
            <div className="section-row">
              <h2>Your app registrations</h2>
              <span className="count-pill">{visible.length}</span>
            </div>
            {visible.length ? (
              <div className="registered-apps">
                {visible.map(({ app, status, id }) => (
                  <Link key={id} href={`/apps/${app.slug}`}>
                    <AppIcon app={app} />
                    <span>
                      <strong>{app.name}</strong>
                      <small>{app.category}</small>
                    </span>
                    <span className="badge">{status}</span>
                    <ArrowUpRight size={18} />
                  </Link>
                ))}
              </div>
            ) : (
              <div className="empty-state account-empty">
                <span className="empty-icon">
                  <Compass size={30} />
                </span>
                <h3>No registrations yet.</h3>
                <p>
                  {user.emailVerified
                    ? "Choose an app to get started."
                    : "Registration updates are sent to your Google Play email."}
                </p>
                <Link className="button primary" href="/apps">
                  Explore apps
                  <ArrowUpRight size={18} />
                </Link>
              </div>
            )}
          </section>
          <div className="account-bottom-grid">
            {user.role === "admin" ? (
              <section className="panel admin-shortcut">
                <h3>Administration</h3>
                <Link
                  className="text-link"
                  href={user.adminReady ? "/admin" : "/account/security"}
                >
                  {user.adminReady ? "Open workspace" : "Verify admin access"}
                  <ArrowUpRight size={17} />
                </Link>
              </section>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
