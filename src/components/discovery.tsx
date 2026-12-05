"use client";
import { useMemo, useState } from "react";
import { Search, SlidersHorizontal, X, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { AppRecord } from "@/lib/domain";
import { AppCard } from "./catalog";
export function Discovery({
  apps,
  initialAvailability = "all",
}: {
  apps: AppRecord[];
  initialAvailability?: string;
}) {
  const [search, setSearch] = useState(""),
    [category, setCategory] = useState("All apps"),
    [availability, setAvailability] = useState(initialAvailability);
  const categories = [
    "All apps",
    ...Array.from(new Set(apps.map((app) => app.category))),
  ];
  const filtered = useMemo(
    () =>
      apps.filter(
        (app) =>
          (category === "All apps" || app.category === category) &&
          `${app.name} ${app.summary} ${app.category}`
            .toLowerCase()
            .includes(search.toLowerCase()) &&
          (availability === "all" ||
            (availability === "open"
              ? app.registration_enabled
              : app.status === availability)),
      ),
    [apps, category, search, availability],
  );
  const hasFilters = Boolean(
    search || category !== "All apps" || availability !== "all",
  );
  const clear = () => {
    setSearch("");
    setCategory("All apps");
    setAvailability("all");
  };
  return (
    <section className="discovery-section container" id="discover">
      <div className="section-heading">
        <div>
          <h2>Apps</h2>
        </div>
        <div className="section-note">
          <span className="mono collection-count">
            {apps.length} {apps.length === 1 ? "app" : "apps"}
          </span>
        </div>
      </div>
      <div className="discovery-tools">
        <div
          className="category-tabs"
          role="group"
          aria-label="Filter by category"
        >
          {categories.map((value) => (
            <button
              key={value}
              aria-pressed={category === value}
              className={category === value ? "selected" : ""}
              onClick={() => setCategory(value)}
            >
              {value}
              {value === "All apps" && <span>{apps.length}</span>}
            </button>
          ))}
        </div>
        <div className="search-tools">
          <label className="search-field">
            <Search size={18} />
            <span className="sr-only">Search apps</span>
            <input
              type="search"
              placeholder="Find an app…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <label className="availability-field">
            <SlidersHorizontal size={17} />
            <span className="sr-only">Filter availability</span>
            <select
              value={availability}
              onChange={(e) => setAvailability(e.target.value)}
            >
              <option value="all">All availability</option>
              <option value="open">Accepting registrations</option>
              {Array.from(new Set(apps.map((a) => a.status))).map((status) => (
                <option key={status}>{status}</option>
              ))}
            </select>
          </label>
        </div>
      </div>
      <div className="filter-feedback" role="status" aria-live="polite">
        {hasFilters && (
          <>
            <span>
              {filtered.length} {filtered.length === 1 ? "app" : "apps"} found
            </span>
            <button className="text-button" onClick={clear}>
              Clear filters <X size={14} />
            </button>
          </>
        )}
      </div>
      <div className="catalog-grid">
        {filtered.map((app, index) => (
          <AppCard key={app.id} app={app} index={index} />
        ))}
      </div>
      {!filtered.length && (
        <div className="empty-state">
          <span className="empty-icon">
            <Search />
          </span>
          <h3>
            {apps.length
              ? "No discoveries here. Yet."
              : "Our next ideas are taking shape."}
          </h3>
          <p>
            {apps.length
              ? "Try another search or clear your filters."
              : "New apps will appear here when they’re ready to explore."}
          </p>
          {hasFilters ? (
            <button className="button secondary" onClick={clear}>
              Clear filters
            </button>
          ) : (
            <Link className="text-link" href="/about">
              About FIND
              <ArrowUpRight size={16} />
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
