import React from "react";

interface FieldProps {
  label?: string;
  hint?: string;
  error?: string;
}

export function FieldLabel({
  children,
  required,
  hint,
}: {
  children: React.ReactNode;
  required?: boolean;
  hint?: string;
}) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between gap-2">
      <label className="text-xs font-medium text-[var(--text-secondary)]">
        {children}
        {required && (
          <span className="ml-0.5 text-[var(--status-danger)]">*</span>
        )}
      </label>
      {hint && <span className="text-[11px] text-[var(--text-muted)]">{hint}</span>}
    </div>
  );
}

export function Input({
  label,
  hint,
  error,
  className = "",
  id,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & FieldProps) {
  const inputId = id || props.name;
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label
          htmlFor={inputId}
          className="text-xs font-medium text-[var(--text-secondary)]"
        >
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={`h-9 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none ${className}`}
        {...props}
      />
      {hint && !error && (
        <span className="text-xs text-[var(--text-muted)]">{hint}</span>
      )}
      {error && (
        <span className="text-xs text-[var(--status-danger)]">{error}</span>
      )}
    </div>
  );
}

export function Textarea({
  label,
  hint,
  error,
  className = "",
  id,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & FieldProps) {
  const areaId = id || props.name;
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label
          htmlFor={areaId}
          className="text-xs font-medium text-[var(--text-secondary)]"
        >
          {label}
        </label>
      )}
      <textarea
        id={areaId}
        className={`w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none ${className}`}
        {...props}
      />
      {hint && !error && (
        <span className="text-xs text-[var(--text-muted)]">{hint}</span>
      )}
      {error && (
        <span className="text-xs text-[var(--status-danger)]">{error}</span>
      )}
    </div>
  );
}

export function Select({
  label,
  hint,
  error,
  className = "",
  id,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & FieldProps) {
  const selectId = id || props.name;
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label
          htmlFor={selectId}
          className="text-xs font-medium text-[var(--text-secondary)]"
        >
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={`h-9 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none ${className}`}
        {...props}
      >
        {children}
      </select>
      {hint && !error && (
        <span className="text-xs text-[var(--text-muted)]">{hint}</span>
      )}
      {error && (
        <span className="text-xs text-[var(--status-danger)]">{error}</span>
      )}
    </div>
  );
}

export const TextInput = Input;
export const TextArea = Textarea;
export const SelectInput = Select;
