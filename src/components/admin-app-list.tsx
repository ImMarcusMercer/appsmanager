"use client";
import Link from "next/link";
import { useState } from "react";
import { Search } from "lucide-react";
import type { AppRecord } from "@/lib/domain";
import { RowActionMenu } from "./row-action-menu";
export function AdminAppList({
  apps,
  registrations,
}: {
  apps: AppRecord[];
  registrations: Record<string, number>;
}) {
  const [search, setSearch] = useState(""),
    [visibility, setVisibility] = useState("all");
  const filtered = apps.filter(
    (app) =>
      `${app.name} ${app.category}`
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (visibility === "all" || app.published === (visibility === "published")),
  );
  return (
    <>
      <div className="admin-table-toolbar">
        <label className="search-field">
          <Search size={18} />
          <span className="sr-only">Search applications</span>
          <input
            type="search"
            placeholder="Search applications…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <label>
          <span className="sr-only">Publication filter</span>
          <select
            value={visibility}
            onChange={(e) => setVisibility(e.target.value)}
          >
            <option value="all">All visibility</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
          </select>
        </label>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Application</th>
              <th>Status</th>
              <th>Registrations</th>
              <th>Visibility</th>
              <th>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((app) => (
              <tr key={app.id}>
                <td>
                  <Link className="table-app" href={`/admin/apps/${app.id}`}>
                    <span className="table-initial">{app.name[0]}</span>
                    <span>
                      <strong>{app.name}</strong>
                      <small>{app.category}</small>
                    </span>
                  </Link>
                </td>
                <td>
                  <span className="badge">{app.status}</span>
                </td>
                <td>
                  <Link href={`/admin/apps/${app.id}/registrations`}>
                    {registrations[app.id] ?? 0}
                  </Link>
                </td>
                <td>
                  <span
                    className={`visibility-label ${app.published ? "published" : ""}`}
                  >
                    <span />
                    {app.published ? "Published" : "Draft"}
                  </span>
                </td>
                <td>
                  <RowActionMenu id={app.id} name={app.name} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!filtered.length && (
          <div className="empty-state">
            <h3>No matching applications.</h3>
            <p>Try another search or visibility filter.</p>
          </div>
        )}
      </div>
      <div className="table-footnote mono">
        {filtered.length} OF {apps.length} APPLICATIONS
      </div>
    </>
  );
}
