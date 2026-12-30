"use client";

import Image from "next/image";
import { X } from "lucide-react";
import { useEffect, useId, type ReactNode } from "react";

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="brand-lockup">
      <Image src="/dumah-mark-light.svg" alt="Dumah" width={26} height={26} priority />
      {!compact && (
        <span className="brand-word">
          dumah<b>.</b>
        </span>
      )}
    </div>
  );
}

export function StatusPill({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  const labels: Record<string, string> = {
    sent: "Sent",
    active: "Active",
    scheduled: "Scheduled",
    draft: "Draft",
    paused: "Paused",
    subscribed: "Subscribed",
    unsubscribed: "Unsubscribed",
    bounced: "Bounced",
    complained: "Complained",
    pending: "Pending",
    verified: "Verified",
    invited: "Invited",
    paid: "Paid",
  };
  return (
    <span className={`pill pill-${normalized}`}>
      <span className="dot" />
      {labels[normalized] ?? status}
    </span>
  );
}

export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" }) {
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
  return <span className={`avatar avatar-${size}`}>{initials}</span>;
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className={`modal-panel ${wide ? "modal-wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="modal-head">
          <div>
            <h2 id={titleId}>{title}</h2>
            {description && <p>{description}</p>}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close dialog">
            <X size={16} />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action && <div className="empty-actions">{action}</div>}
    </div>
  );
}

export const formatNumber = (value: number) => new Intl.NumberFormat("en-US").format(value);
export const formatCompact = (value: number) =>
  new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(value);
export const formatDate = (value: string | Date | null | undefined, includeTime = false) =>
  value
    ? new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        ...(includeTime ? { hour: "numeric", minute: "2-digit" } : {}),
      }).format(new Date(value))
    : "—";

export function relativeTime(value: string | Date) {
  const date = new Date(value);
  const diff = Date.now() - date.getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 1) return `${Math.floor(days / 7)}w ago`;
  return `${months}mo ago`;
}

export function classNames(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

export function maskKey(key: string, visibleStart = 6, visibleEnd = 4) {
  if (key.length <= visibleStart + visibleEnd + 3) return key;
  return `${key.slice(0, visibleStart)}${"•".repeat(18)}${key.slice(-visibleEnd)}`;
}
