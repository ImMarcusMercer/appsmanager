"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FindMark } from './brand';
import {
  LayoutDashboard,
  Layers,
  Users,
  Mail,
  ArrowUpRight,
  Plus,
  ShieldCheck,
} from "lucide-react";
export function AdminSidebar() {
  const path = usePathname();
  return (
    <aside className="admin-sidebar">
      <div className="workspace-label">
        <span className="workspace-square"><FindMark/></span>
        <span>
          FIND Workspace<small>Administration</small>
        </span>
      </div>
      <span className="mono sidebar-caption">MANAGE YOUR ECOSYSTEM</span>
      <nav aria-label="Workspace navigation">
        <Link
          href="/admin"
          aria-current={path === "/admin" ? "page" : undefined}
        >
          <LayoutDashboard size={18} />
          Overview
        </Link>
        <Link
          href="/admin#applications"
          aria-current={
            path.startsWith("/admin/apps") && !path.includes("/registrations")
              ? "page"
              : undefined
          }
        >
          <Layers size={18} />
          Applications
        </Link>
        <Link
          href="/admin/registrations"
          aria-current={path.includes("/registrations") ? "page" : undefined}
        >
          <Users size={18} />
          Registrations
        </Link>
        <Link href="/admin#email-queue">
          <Mail size={18} />
          Email queue
        </Link>
      </nav>
      <Link className="button sidebar-create" href="/admin/apps/new">
        <Plus size={17} />
        Add application
      </Link>
      <div className="sidebar-bottom">
        <span>
          <ShieldCheck size={16} />
          Private workspace
        </span>
        <Link href="/">
          View public site
          <ArrowUpRight size={16} />
        </Link>
      </div>
    </aside>
  );
}
