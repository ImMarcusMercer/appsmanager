"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  UserRound,
  X,
} from "lucide-react";
import { logout } from "@/app/actions";
type NavUser = {
  email?: string;
  role: "admin" | "member";
  adminReady: boolean;
} | null;
export function Navigation({ user }: { user: NavUser }) {
  const path = usePathname(),
    [mobile, setMobile] = useState(false),
    [account, setAccount] = useState(false);
  const menu = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null),
    mobileTrigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    setMobile(false);
    setAccount(false);
  }, [path]);
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (menu.current && !menu.current.contains(e.target as Node))
        setAccount(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && (account || mobile)) {
        if (account) trigger.current?.focus();
        else mobileTrigger.current?.focus();
        setAccount(false);
        setMobile(false);
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [account, mobile]);
  const links = [
    { href: "/apps", label: "Discover" },
    { href: "/about", label: "About Us" },
    ...(user?.adminReady ? [{ href: "/admin", label: "Workspace" }] : []),
  ];
  return (
    <>
      <nav
        className={`main-nav ${mobile ? "is-open" : ""}`}
        aria-label="Main navigation"
        id="main-navigation"
      >
        {links.map((link) => {
          const active =
            link.href === "/apps"
              ? path === "/" || path.startsWith("/apps")
              : path.startsWith(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              onClick={() => setMobile(false)}
            >
              {link.label}
              <span className="nav-indicator" />
            </Link>
          );
        })}
      </nav>
      <div className="auth-nav">
        {user ? (
          <div className="account-menu" ref={menu}>
            <button
              ref={trigger}
              className="account-trigger"
              onClick={() => setAccount(!account)}
              aria-expanded={account}
              aria-controls="account-navigation"
              aria-label="Open account menu"
            >
              <span className="avatar">
                {user.email?.slice(0, 1).toUpperCase() ?? "F"}
              </span>
              <span className="account-trigger-label">My account</span>
              <ChevronDown size={15} className={account ? "rotated" : ""} />
            </button>
            {account && (
              <div className="account-dropdown" id="account-navigation">
                <div className="menu-identity">
                  <span className="mono">SIGNED IN AS</span>
                  <strong>{user.email}</strong>
                </div>
                <Link href="/account" onClick={() => setAccount(false)}>
                  <UserRound size={17} />
                  Account center
                  <ArrowUpRight size={15} />
                </Link>
                {user.adminReady && (
                  <Link href="/admin" onClick={() => setAccount(false)}>
                    <LayoutDashboard size={17} />
                    Admin workspace
                    <ArrowUpRight size={15} />
                  </Link>
                )}
                <form action={logout}>
                  <button>
                    <LogOut size={17} />
                    Sign out
                  </button>
                </form>
              </div>
            )}
          </div>
        ) : (
          <Link className="nav-signin" href="/sign-in">
            Sign in <ArrowUpRight size={17} />
          </Link>
        )}
        <button
          ref={mobileTrigger}
          className="mobile-toggle"
          aria-label={mobile ? "Close navigation" : "Open navigation"}
          aria-controls="main-navigation"
          aria-expanded={mobile}
          onClick={() => setMobile(!mobile)}
        >
          {mobile ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>
    </>
  );
}
