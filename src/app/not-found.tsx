"use client";

import Link from "next/link";
import { ArrowLeft, FileQuestion } from "lucide-react";
import { useI18n } from "@/components/providers/I18nProvider";
import { Button } from "@/components/ui/Button";

export default function NotFoundPage() {
  const { dict } = useI18n();

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4 text-[var(--text-primary)]">
      <div className="w-full max-w-md rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center shadow-xs">
        <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-muted)] text-[var(--accent-primary)]">
          <FileQuestion className="h-5 w-5" />
        </div>
        <div className="text-xs font-mono uppercase tracking-widest text-[var(--text-muted)]">
          {dict.errors.notFoundCode}
        </div>
        <h1 className="mt-1.5 text-lg font-semibold text-[var(--text-primary)]">
          {dict.errors.notFoundTitle}
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
          {dict.errors.notFoundDesc}
        </p>
        <div className="mt-6 flex justify-center">
          <Link href="/dashboard">
            <Button variant="primary">
              <ArrowLeft className="h-3.5 w-3.5" />
              {dict.errors.backToDashboard}
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
