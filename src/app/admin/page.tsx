import Link from "next/link";
import { ArrowUpRight, Plus, Layers, Users, Clock3, Mail } from "lucide-react";
import { db, requireAdminPage } from "@/lib/supabase";
import { ProcessJobs } from "./process-jobs";
import { localMode } from "@/lib/local-database";
import { AdminAppList } from "@/components/admin-app-list";
import type { AppRecord } from "@/lib/domain";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };
export type Overview = {
  apps: number;
  published: number;
  registrations: number;
  pending: number;
  queued: number;
  per_app: Record<string, number>;
};
export default async function Admin() {
  const user = await requireAdminPage();
  const [catalog, overview] = await Promise.all([
    db().from("apps").select("*").order("created_at"),
    db().rpc("admin_overview", { p_admin: user.id }),
  ]);
  if (catalog.error || overview.error)
    throw new Error("Unable to load workspace. Check database migrations.");
  const stats = overview.data as Overview;
  return (
    <section className="page-wrap">
      <div className="admin-heading">
        <div>
          <h1>Overview</h1>
        </div>
        <Link className="button primary" href="/admin/apps/new">
          <Plus size={17} />
          Add app
        </Link>
      </div>
      <div className="admin-stats">
        {[
          {
            label: "Applications",
            value: stats.apps,
            note: `${stats.published} published`,
            icon: Layers,
          },
          {
            label: "Registrations",
            value: stats.registrations,
            note: "Across all applications",
            icon: Users,
          },
          {
            label: "Awaiting review",
            value: stats.pending,
            note: "Verified registrations",
            icon: Clock3,
          },
          {
            label: "Email queue",
            value: stats.queued,
            note: "Pending or processing",
            icon: Mail,
          },
        ].map(({ label, value, note, icon: Icon }) => (
          <article key={label}>
            <div>
              <span>{label}</span>
              <Icon size={18} />
            </div>
            <strong>{value}</strong>
            <small>{note}</small>
          </article>
        ))}
      </div>
      <section className="admin-panel applications-panel" id="applications">
        <div className="section-row">
          <div>
            <h2>App Management</h2>
          </div>
          <span className="count-pill">{catalog.data.length}</span>
        </div>
        <AdminAppList
          apps={catalog.data as AppRecord[]}
          registrations={stats.per_app}
        />
      </section>
      <section className="admin-panel queue-panel" id="email-queue">
        <div>
          <h2>Email queue</h2>
          <p>Send queued verification and testing emails.</p>
        </div>
        <div>
          <ProcessJobs />
          {localMode() && (
            <Link className="text-link" href="/admin/outbox">
              Open local outbox
              <ArrowUpRight size={16} />
            </Link>
          )}
        </div>
      </section>
    </section>
  );
}
