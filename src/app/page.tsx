import Link from "next/link";
import { ArrowUpRight, ArrowRight } from "lucide-react";
import { apps } from "@/lib/catalog";
import { Discovery } from "@/components/discovery";
import { Ecosystem } from "@/components/ecosystem";
export const dynamic = "force-dynamic";
export default async function Home() {
  const catalog = await apps();
  return (
    <>
      <section className="discovery-hero container">
        <div className="hero-copy">
          <h1>
            Discover
            <br />
            what’s{" "}
            <span className="hero-next">
              next<span className="headline-dot">.</span>
              <svg viewBox="0 0 340 14" aria-hidden="true">
                <path
                  d="M3 11C90 1 213-2 337 8"
                  stroke="currentColor"
                  strokeWidth="3"
                  fill="none"
                />
              </svg>
            </span>
          </h1>
          <p>Discover apps and register for early access.</p>
          <div className="hero-actions">
            <a className="button primary" href="#discover">
              Explore apps <ArrowUpRight size={19} />
            </a>
            <Link className="text-link" href="/about">
              About FIND <ArrowRight size={17} />
            </Link>
          </div>
        </div>
        <Ecosystem apps={catalog} />
      </section>
      <Discovery apps={catalog} />
    </>
  );
}
