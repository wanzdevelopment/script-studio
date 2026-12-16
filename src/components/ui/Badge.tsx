import React from "react";

type BadgeTone = "neutral" | "accent" | "saved" | "warning" | "danger";

export function Badge({
  tone = "neutral",
  children,
  className = "",
}: {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}) {
  const styles: Record<BadgeTone, string> = {
    neutral:
      "bg-[var(--bg-muted)] text-[var(--text-secondary)] border-[var(--border-subtle)]",
    accent:
      "bg-[var(--accent-soft)] text-[var(--accent-primary)] border-[var(--accent-primary)]/20",
    saved:
      "bg-[var(--status-saved-bg)] text-[var(--status-saved)] border-[var(--status-saved)]/25",
    warning:
      "bg-[var(--status-warning-bg)] text-[var(--status-warning)] border-[var(--status-warning)]/25",
    danger:
      "bg-[var(--status-danger-bg)] text-[var(--status-danger)] border-[var(--status-danger)]/25",
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium border ${styles[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
