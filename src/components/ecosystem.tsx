import Link from "next/link";
import type { AppRecord } from "@/lib/domain";
import { AppIcon } from "./app-visual";
import { FindMark } from "./brand";
import { ArrowUpRight } from "lucide-react";
export function Ecosystem({ apps }: { apps: AppRecord[] }) {
  return (
    <div className="ecosystem-visual">
      <div className="ecosystem-grid" />
      <svg
        className="orbit-lines"
        viewBox="0 0 600 520"
        fill="none"
        aria-hidden="true"
      >
        <ellipse cx="300" cy="270" rx="190" ry="183" stroke="currentColor" />
        <ellipse
          cx="300"
          cy="270"
          rx="255"
          ry="118"
          transform="rotate(-32 300 270)"
          stroke="currentColor"
        />
        <ellipse
          cx="300"
          cy="270"
          rx="137"
          ry="238"
          transform="rotate(-32 300 270)"
          stroke="currentColor"
          strokeDasharray="3 7"
        />
        <path
          d="M50 270h500M300 15v495"
          stroke="currentColor"
          strokeDasharray="2 8"
        />
        <circle cx="300" cy="270" r="65" stroke="currentColor" />
        <circle cx="110" cy="270" r="5" fill="#D4F478" />
        <circle cx="490" cy="270" r="4" fill="#D4F478" />
      </svg>
      <div className="ecosystem-core">
        <FindMark />
      </div>
      {apps.slice(0, 3).map((app, index) => (
        <Link
          key={app.id}
          href={`/apps/${app.slug}`}
          className={`orbit-app orbit-app-${index}`}
        >
          <AppIcon app={app} />
          <span>
            <strong>{app.name}</strong>
            <small>{app.category}</small>
          </span>
          <ArrowUpRight size={16} />
        </Link>
      ))}
      <span className="eco-plus plus-a" aria-hidden="true">
        +
      </span>
      <span className="eco-plus plus-b" aria-hidden="true">
        +
      </span>
    </div>
  );
}
