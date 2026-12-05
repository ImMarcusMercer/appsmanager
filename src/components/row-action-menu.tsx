"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MoreHorizontal, ArrowUpRight } from "lucide-react";
export function RowActionMenu({ id, name }: { id: string; name: string }) {
  const popup = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null),
    [open, setOpen] = useState(false);
  const menuId = `actions-${id}`;
  useEffect(() => {
    const close = () => {
      if (popup.current?.matches(":popover-open")) popup.current.hidePopover();
    };
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, []);
  return (
    <div className="row-action-menu">
      <button
        ref={trigger}
        type="button"
        className="row-menu-trigger"
        aria-label={`Actions for ${name}`}
        aria-expanded={open}
        aria-controls={menuId}
        popoverTarget={menuId}
        onClick={() => {
          if (!trigger.current || !popup.current) return;
          const rect = trigger.current.getBoundingClientRect();
          popup.current.style.left =
            Math.max(12, Math.min(innerWidth - 192, rect.right - 180)) + "px";
          popup.current.style.top =
            (innerHeight - rect.bottom < 160
              ? Math.max(12, rect.top - 150)
              : rect.bottom + 6) + "px";
        }}
      >
        <MoreHorizontal size={21} />
      </button>
      <div
        id={menuId}
        ref={popup}
        popover="auto"
        className="row-actions-popover"
        onToggle={(e) => setOpen(e.currentTarget.matches(":popover-open"))}
      >
        <Link href={`/admin/apps/${id}`}>
          Edit app
          <ArrowUpRight size={14} />
        </Link>
        <Link href={`/admin/apps/${id}#email-templates`}>Email templates</Link>
        <Link href={`/admin/apps/${id}/registrations`}>Registrations</Link>
      </div>
    </div>
  );
}
