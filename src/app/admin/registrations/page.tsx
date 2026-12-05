import Link from "next/link";
import { Users, ArrowUpRight } from "lucide-react";
import { db, requireAdminPage } from "@/lib/supabase";
import type { Overview } from "../page";
export default async function RegistrationIndex() {
  const user = await requireAdminPage();
  const [catalog, overview] = await Promise.all([
    db().from("apps").select("id,name,category").order("created_at"),
    db().rpc("admin_overview", { p_admin: user.id }),
  ]);
  if (catalog.error || overview.error)
    throw new Error("Unable to load registrations.");
  const stats = overview.data as Overview;
  return (
    <section className="page-wrap">
      <span className="workspace-breadcrumb mono">
        WORKSPACE / REGISTRATIONS
      </span>
      <div className="admin-heading">
        <div>
          <h1>Registrations</h1>
          <p>
            Choose an app to review its registrations and manage testing access.
          </p>
        </div>
      </div>
      <div className="registration-app-list">
        {catalog.data.map((app) => (
          <Link href={`/admin/apps/${app.id}/registrations`} key={app.id}>
            <span className="feature-icon">
              <Users size={20} />
            </span>
            <span>
              <strong>{app.name}</strong>
              <small>{app.category}</small>
            </span>
            <span className="count-pill">{stats.per_app[app.id] ?? 0}</span>
            <ArrowUpRight size={19} />
          </Link>
        ))}
      </div>
      {!catalog.data.length && (
        <div className="empty-state">
          <h2>Your first app starts here.</h2>
          <Link className="button primary" href="/admin/apps/new">
            Add an app
          </Link>
        </div>
      )}
    </section>
  );
}
