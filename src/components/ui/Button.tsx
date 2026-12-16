import React from "react";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  variant = "secondary",
  size = "md",
  className = "",
  disabled,
  children,
  ...props
}: ButtonProps) {
  const sizeCls =
    size === "sm"
      ? "h-8 px-2.5 text-xs"
      : size === "lg"
        ? "h-10 px-5 text-sm"
        : "h-9 px-3.5 text-sm";

  const variantStyles: Record<ButtonVariant, string> = {
    primary:
      "bg-[var(--accent-primary)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] border border-transparent",
    secondary:
      "bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-muted)]",
    ghost:
      "bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-muted)] border border-transparent",
    danger:
      "bg-[var(--status-danger-bg)] text-[var(--status-danger)] border border-[var(--status-danger)]/30 hover:bg-[var(--status-danger)] hover:text-white",
  };

  return (
    <button
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${sizeCls} ${variantStyles[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
