"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { BRAND_CONFIG } from "@/config/brand";
import { getDictionary, type Dictionary, type Locale } from "@/i18n";

interface I18nContextValue {
  locale: Locale;
  dict: Dictionary;
  setLocale: (next: Locale, persist?: boolean) => Promise<void>;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({
  initialLocale,
  children,
}: {
  initialLocale: Locale;
  children: React.ReactNode;
}) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  const setLocale = useCallback(async (next: Locale, persist = true) => {
    setLocaleState(next);
    document.cookie = `${BRAND_CONFIG.localeCookieName}=${next}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
    if (persist) {
      try {
        await fetch("/api/settings", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ uiLanguage: next }),
        });
      } catch {
        // Ignore if unauthenticated (e.g., on /login)
      }
    }
  }, []);

  const dict = getDictionary(locale);

  return (
    <I18nContext.Provider value={{ locale, dict, setLocale }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used within I18nProvider");
  }
  return ctx;
}
