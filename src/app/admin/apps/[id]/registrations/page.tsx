import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { db, requireAdminPage } from "@/lib/supabase";
import { transition, deleteRegistration } from "@/app/actions";
import { ConfirmAction } from "@/components/confirm-action";
function Action({
  id,
  status,
  children,
}: {
  id: string;
  status: string;
  children: React.ReactNode;
}) {
  if (status === "rejected")
    return (
      <ConfirmAction
        action={transition}
        fields={{ id, status }}
        label="Reject"
        message="Decline this registration and cancel pending invitation jobs. If Google Play access was granted, it must also be removed there."
      />
    );
  return (
    <form action={transition}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <button className="small-button">{children}</button>
    </form>
  );
}
export default async function Registrations({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string; page?: string; notice?: string }>;
}) {
  await requireAdminPage();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const filters = await searchParams,
    page = Math.floor(Math.max(1, Math.min(100000, Number(filters.page) || 1)));
  const { data: app, error } = await db()
    .from("apps")
    .select("name")
    .eq("id", id)
    .single();
  if (error || !app) notFound();
  let query = db()
    .from("tester_registrations")
    .select("*")
    .eq("app_id", id)
    .order("created_at", { ascending: false })
    .range((page - 1) * 50, page * 50 - 1);
  if (filters.status) query = query.eq("status", filters.status);
  const { data: registrations, error: registrationError } = await query;
  if (registrationError) throw new Error("Unable to load registrations.");
  const pageUrl = (value: number) =>
    `?page=${value}&status=${encodeURIComponent(filters.status ?? "")}`;
  return (
    <section className="page-wrap">
      <Link className="text-link" href={`/admin/apps/${id}`}>
        ← {app.name}
      </Link>
      <div className="admin-heading">
        <h1>Registrations</h1>
        <a
          className="button primary"
          href={`/api/admin/export?app=${id}&format=registrations`}
        >
          Export CSV ↓
        </a>
      </div>
      {filters.notice && <p className="notice">{filters.notice}</p>}
      <div className="toolbar">
        <form method="get">
          <label>
            Status
            <select name="status" defaultValue={filters.status ?? ""}>
              <option value="">All statuses</option>
              {[
                "unverified",
                "pending",
                "approved",
                "added",
                "invited",
                "rejected",
                "withdrawn",
              ].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <button className="small-button">Filter</button>
        </form>
        <a className="text-link" href={`/api/admin/export?app=${id}`}>
          Export Play tester list ↓
        </a>
      </div>
      <div className="admin-panel table-scroll">
        <table>
          <thead>
            <tr>
              <th>Email</th>
              <th>Status</th>
              <th>Registered</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {registrations.map((r) => (
              <tr key={r.id}>
                <td>{r.email}</td>
                <td>
                  <span className="badge">{r.status}</span>
                  {r.external_removal_required && (
                    <p className="error">Remove from Google Play</p>
                  )}
                </td>
                <td>
                  {new Date(r.created_at).toLocaleDateString("en-PH", {
                    timeZone: "Asia/Manila",
                  })}
                </td>
                <td>
                  <div className="row-actions">
                    {r.status === "pending" && (
                      <Action id={r.id} status="approved">
                        Approve
                      </Action>
                    )}
                    {["pending", "approved", "added"].includes(r.status) && (
                      <Action id={r.id} status="rejected">
                        Reject
                      </Action>
                    )}
                    {r.status === "approved" && (
                      <Action id={r.id} status="added">
                        Confirm added in Play
                      </Action>
                    )}
                    {r.external_removal_required && (
                      <Action id={r.id} status="removal_confirmed">
                        Confirm removed
                      </Action>
                    )}
                    {["withdrawn", "rejected"].includes(r.status) &&
                      !r.external_removal_required && (
                        <ConfirmAction
                          action={deleteRegistration}
                          fields={{ id: r.id }}
                          label="Delete registration data"
                          message="This permanently deletes the registration, related email jobs, token records, and local outbox copies. This action cannot be undone."
                        />
                      )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!registrations.length && <p>No registrations.</p>}
      </div>
      <div className="pagination">
        {page > 1 && <Link href={pageUrl(page - 1)}>← Previous</Link>}
        <span>Page {page}</span>
        {registrations.length === 50 && (
          <Link href={pageUrl(page + 1)}>Next →</Link>
        )}
      </div>
    </section>
  );
}
