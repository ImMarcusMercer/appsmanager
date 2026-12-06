import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowUpRight,
  ArrowRight,
  ChevronRight,
  Smartphone,
  ShieldCheck,
  Mail,
  Download,
} from "lucide-react";
import { apps } from "@/lib/catalog";
import { identity } from "@/lib/supabase";
import { RegistrationForm } from "@/components/forms";
import { AppIcon, AppArtwork, appTheme } from "@/components/app-visual";
import { appPreviews } from "@/lib/app-media";
import { AppCard } from "@/components/catalog";
export const dynamic = "force-dynamic";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const app = (await apps()).find((a) => a.slug === slug);
  return { title: app?.name ?? "App not found", description: app?.summary };
}
export default async function AppDetail({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params,
    catalog = await apps(),
    app = catalog.find((a) => a.slug === slug);
  if (!app) notFound();
  const user = await identity();
  const related = catalog.filter((a) => a.id !== app.id).slice(0, 2),
    screenshots = appPreviews(app),
    download = app.package_name && app.status === "Released";
  return (
    <div className={`product-page theme-${appTheme(app)}`}>
      <section className="product-header container">
        <nav className="breadcrumb" aria-label="Breadcrumb">
          <Link href="/apps">Discover</Link>
          <ChevronRight size={14} />
          <span aria-current="page">{app.name}</span>
        </nav>
        <div className="product-heading">
          <AppIcon app={app} />
          <div>
            <span className="mono product-category">
              {app.category} / ANDROID
            </span>
            <h1>{app.name}</h1>
            <p>{app.summary}</p>
            <div className="product-meta">
              <span className="badge">
                <span className="status-dot" />
                {app.status}
              </span>
              <span>
                <Smartphone size={15} />
                Android
              </span>
              {app.registration_enabled && (
                <span className="registration-open">
                  <span className="signal-dot" />
                  Accepting registrations
                </span>
              )}
            </div>
          </div>
          <a
            className="button primary product-primary"
            href={
              download
                ? `https://play.google.com/store/apps/details?id=${encodeURIComponent(app.package_name)}`
                : "#early-access"
            }
          >
            {download ? (
              <>
                <Download size={18} />
                Google Play
              </>
            ) : (
              <>
                Register interest
                <ArrowUpRight size={18} />
              </>
            )}
          </a>
        </div>
      </section>
      <div className="detail-grid container">
        <div className="product-content">
          <div className="product-showcase">
            <AppArtwork app={app} />
          </div>
          <section className="overview-section">
            <h2>About {app.name}</h2>
            <div className="description">{app.description}</div>
          </section>
          {screenshots.length > 0 && (
            <section className="screenshots-section">
              <div className="section-row">
                <h2>A closer look</h2>
                <span className="mono">
                  {screenshots.length}{" "}
                  {screenshots.length === 1 ? "IMAGE" : "IMAGES"}
                </span>
              </div>
              <div className="detail-gallery">
                {screenshots.map((image) => (
                  <a
                    key={image.id}
                    href={`/media/${image.id}`}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Open ${image.alt_text || app.name + " image"}`}
                  >
                    <img
                      src={`/media/${image.id}`}
                      alt={image.alt_text || `${app.name} preview`}
                      loading="lazy"
                    />
                  </a>
                ))}
              </div>
            </section>
          )}
          <section className="testing-info">
            <h2>Testing FAQ</h2>
            <details className="faq-item">
              <summary>Does registering give me testing access?</summary>
              <p>
                Registration records your interest. We first verify your email,
                review your application, and confirm your Google Play testing
                access. You’ll receive an invitation when you can join.
              </p>
            </details>
            <details className="faq-item">
              <summary>Which email should I use?</summary>
              <p>
                Use the Google account you use for Google Play. It does not have
                to be a Gmail address. Open your invitation using the same
                account.
              </p>
            </details>
          </section>
        </div>
        <aside className="registration-rail" id="early-access">
          <div className="signup-panel">
            <div className="panel-eyebrow">
              <Mail size={17} />
              <span className="mono">EARLY ACCESS</span>
            </div>
            <h2>Register interest</h2>
            <p>We’ll email you when testing access is ready.</p>
            <RegistrationForm
              appId={app.id}
              enabled={app.registration_enabled}
              email={user?.email}
            />
            <div className="registration-trust">
              <ShieldCheck size={17} />
              <span>Your email stays private. No account required.</span>
            </div>
          </div>
          <ol className="testing-journey">
            <li>
              <span>01</span>
              <div>
                <strong>Register your interest</strong>
                <p>Confirm your email to join the list.</p>
              </div>
            </li>
            <li>
              <span>02</span>
              <div>
                <strong>Receive your invitation</strong>
                <p>We’ll email you when access is ready.</p>
              </div>
            </li>
            <li>
              <span>03</span>
              <div>
                <strong>Join the testing program</strong>
                <p>Opt in on Google Play and explore.</p>
              </div>
            </li>
          </ol>
        </aside>
      </div>
      {related.length > 0 && (
        <section className="related-section container">
          <div className="section-row">
            <div>
              <h2>More apps</h2>
            </div>
            <Link className="text-link" href="/apps">
              All apps
              <ArrowRight size={17} />
            </Link>
          </div>
          <div className="related-grid">
            {related.map((app) => (
              <AppCard key={app.id} app={app} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
