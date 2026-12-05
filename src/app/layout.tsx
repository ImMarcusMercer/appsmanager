import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { identity } from "@/lib/supabase";
import { headers } from "next/headers";
import { SecurityNonce } from "@/components/security-nonce";
import { Brand } from "@/components/brand";
import { Navigation } from "@/components/navigation";
import "./globals.css";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { default: "FIND — The Discovery Experience", template: "%s · FIND" },
  description:
    "Explore our growing collection of apps, experience new ideas, and become part of what we’re building.",
};
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await identity(),
    nonce = (await headers()).get("x-nonce") ?? "";
  const contact = process.env.PRIVACY_CONTACT_EMAIL;
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <header className="site-header">
          <div className="header-inner container">
            <Brand showName />
            <Navigation
              user={
                user
                  ? {
                      email: user.email,
                      role: user.role,
                      adminReady: user.adminReady,
                    }
                  : null
              }
            />
          </div>
        </header>
        <main id="main">
          <SecurityNonce nonce={nonce}>{children}</SecurityNonce>
        </main>
        <footer className="site-footer">
          <div className="footer-main container">
            <div className="footer-brand">
              <Brand />
              <p>Apps and early access.</p>
            </div>
            <div className="footer-links">
              <div>
                <span className="mono">EXPLORE</span>
                <Link href="/apps">
                  Discover apps <ArrowUpRight size={14} />
                </Link>
                <Link href="/about">
                  About Us <ArrowUpRight size={14} />
                </Link>
              </div>
              <div>
                <span className="mono">THE DETAILS</span>
                <Link href="/privacy">
                  Privacy policy <ArrowUpRight size={14} />
                </Link>
                {contact && (
                  <a href={`mailto:${contact}`}>
                    Get in touch <ArrowUpRight size={14} />
                  </a>
                )}
                <Link href="/account">
                  Your account <ArrowUpRight size={14} />
                </Link>
              </div>
            </div>
          </div>
          <div className="footer-bottom container">
            <small>
              © {new Date().getFullYear()} FIND. All rights reserved.
            </small>
            <a href="#main" className="back-top" aria-label="Back to top">
              Back to top ↑
            </a>
          </div>
        </footer>
      </body>
    </html>
  );
}
