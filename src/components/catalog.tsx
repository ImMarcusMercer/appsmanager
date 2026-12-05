import Link from "next/link";
import { ArrowUpRight, ArrowRight, Smartphone } from "lucide-react";
import type { AppRecord } from "@/lib/domain";
import { AppArtwork, AppIcon, appTheme } from "./app-visual";
export function AppCard({
  app,
  index = 0,
}: {
  app: AppRecord;
  index?: number;
}) {
  return (
    <article
      className={`app-card theme-${appTheme(app)}`}
      style={{ "--card-index": index } as React.CSSProperties}
    >
      <Link
        className="app-art"
        href={`/apps/${app.slug}`}
        aria-label={`Explore ${app.name}`}
      >
        <AppArtwork app={app} />
        <span className="art-open">
          <ArrowUpRight size={20} />
        </span>
      </Link>
      <div className="app-card-body">
        <div className="card-topline">
          <AppIcon app={app} />
          <span
            className={`badge status-${app.status.toLowerCase().replaceAll(" ", "-")}`}
          >
            <span className="status-dot" />
            {app.status}
          </span>
        </div>
        <h3>
          <Link href={`/apps/${app.slug}`}>{app.name}</Link>
        </h3>
        <p>{app.summary}</p>
        <div className="card-meta">
          <span>{app.category}</span>
          <span>
            <Smartphone size={13} />
            Android
          </span>
        </div>
        <Link className="card-action" href={`/apps/${app.slug}`}>
          Explore app
          <ArrowRight size={18} />
        </Link>
      </div>
    </article>
  );
}
