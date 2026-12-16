"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clapperboard, Languages, Lock } from "lucide-react";
import { useI18n } from "@/components/providers/I18nProvider";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/FormFields";
import { BRAND_CONFIG } from "@/config/brand";

export default function LoginPage() {
  const { dict, locale, setLocale } = useI18n();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        if (res.status === 429) {
          setError(dict.auth.rateLimited);
        } else {
          setError(dict.auth.invalidCredentials);
        }
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError(dict.auth.invalidCredentials);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-canvas)] px-4 py-10">
      <div className="mb-6 flex w-full max-w-md items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded border border-[var(--border-strong)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]">
            <Clapperboard className="h-4 w-4" />
          </div>
          <span className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
            {BRAND_CONFIG.productName}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setLocale(locale === "vi" ? "en" : "vi", false)}
          className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] cursor-pointer"
        >
          <Languages className="h-3.5 w-3.5" />
          {locale === "vi" ? "VI / EN" : "EN / VI"}
        </button>
      </div>

      <div className="w-full max-w-md rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-7">
        <h1 className="text-lg font-semibold text-[var(--text-primary)]">
          {dict.auth.loginTitle}
        </h1>
        <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
          {dict.auth.loginSubtitle}
        </p>

        <form onSubmit={onSubmit} className="mt-5 space-y-4">
          <Input
            label={dict.auth.email}
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Input
            label={dict.auth.password}
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          {error && (
            <div className="rounded border border-[var(--status-danger)]/30 bg-[var(--status-danger-bg)] px-3 py-2 text-xs text-[var(--status-danger)]">
              {error}
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={busy}
          >
            {busy ? dict.common.loading : dict.auth.loginAction}
          </Button>
        </form>

        <div className="mt-5 border-t border-[var(--border-subtle)] pt-4 text-center">
          <Link
            href="/register"
            className="text-xs font-medium text-[var(--accent-primary)] hover:underline"
          >
            {dict.auth.switchToRegister}
          </Link>
        </div>
      </div>

      <div className="mt-4 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
        <Lock className="h-3 w-3" />
        <span>{dict.auth.privacyStatement}</span>
      </div>
    </div>
  );
}
