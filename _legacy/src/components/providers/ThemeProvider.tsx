"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { BRAND_CONFIG } from "@/config/brand";
import type { UiTheme } from "@/lib/domain/enums";

interface ThemeContextValue {
  theme: UiTheme;
  setTheme: (next: UiTheme, persist?: boolean) => Promise<void>;
  toggleTheme: () => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({
  initialTheme,
  children,
}: {
  initialTheme: UiTheme;
  children: React.ReactNode;
}) {
  const [theme, setThemeState] = useState<UiTheme>(initialTheme);

  const setTheme = useCallback(async (next: UiTheme, persist = true) => {
    setThemeState(next);
    document.documentElement.setAttribute("data-theme", next);
    document.cookie = `${BRAND_CONFIG.themeCookieName}=${next}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
    if (persist) {
      try {
        await fetch("/api/settings", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ theme: next }),
        });
      } catch {
        // Ignore if unauthenticated
      }
    }
  }, []);

  const toggleTheme = useCallback(async () => {
    const next: UiTheme = theme === "light" ? "dark" : "light";
    await setTheme(next, true);
  }, [theme, setTheme]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return ctx;
}
