"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, RotateCcw } from "lucide-react";
import { useI18n } from "@/components/providers/I18nProvider";
import { Button } from "@/components/ui/Button";

export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { dict } = useI18n();

  useEffect(() => {
    console.error("[AppErrorBoundary]", error?.digest || error?.message);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4 text-[var(--text-primary)]">
      <div className="w-full max-w-md rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center shadow-xs">
        <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--status-danger-bg)] text-[var(--status-danger)]">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <h1 className="text-lg font-semibold text-[var(--text-primary)]">
          {dict.errors.unexpectedTitle}
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
          {dict.errors.unexpectedDesc}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <Button variant="primary" onClick={() => reset()}>
            <RotateCcw className="h-3.5 w-3.5" />
            {dict.errors.tryAgain}
          </Button>
          <Link href="/dashboard">
            <Button variant="secondary">
              <ArrowLeft className="h-3.5 w-3.5" />
              {dict.errors.backToDashboard}
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
