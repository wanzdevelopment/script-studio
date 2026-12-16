import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  getDictionary,
  normalizeLocale,
  type Dictionary,
  type Locale,
} from "@shared/i18n";
import { useAppConfig } from "@renderer/providers/AppConfigProvider";

interface I18nContextValue {
  locale: Locale;
  dict: Dictionary;
  setLocale: (next: Locale, persist?: boolean) => Promise<void>;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const { config, updatePreferences } = useAppConfig();
  const [locale, setLocaleState] = useState<Locale>("vi");

  useEffect(() => {
    if (config?.uiLanguage) {
      const normalized = normalizeLocale(config.uiLanguage);
      setLocaleState(normalized);
      document.documentElement.setAttribute("lang", normalized);
    }
  }, [config?.uiLanguage]);

  const setLocale = useCallback(
    async (next: Locale, persist = true) => {
      setLocaleState(next);
      document.documentElement.setAttribute("lang", next);
      if (persist) {
        try {
          await updatePreferences({ uiLanguage: next });
        } catch {
          // Ignore transient IPC error while still updating UI immediately
        }
      }
    },
    [updatePreferences]
  );

  const dict = getDictionary(locale);

  return (
    <I18nContext.Provider value={{ locale, dict, setLocale }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used within I18nProvider");
  }
  return ctx;
}
