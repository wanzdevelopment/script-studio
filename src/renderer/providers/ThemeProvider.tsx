import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type { UiTheme } from "@shared/domain/enums";
import { useAppConfig } from "@renderer/providers/AppConfigProvider";

interface ThemeContextValue {
  theme: UiTheme;
  setTheme: (next: UiTheme, persist?: boolean) => Promise<void>;
  toggleTheme: () => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { config, updatePreferences } = useAppConfig();
  const [theme, setThemeState] = useState<UiTheme>("light");

  useEffect(() => {
    if (config?.theme) {
      const next: UiTheme = config.theme === "dark" ? "dark" : "light";
      setThemeState(next);
      document.documentElement.setAttribute("data-theme", next);
    }
  }, [config?.theme]);

  const setTheme = useCallback(
    async (next: UiTheme, persist = true) => {
      setThemeState(next);
      document.documentElement.setAttribute("data-theme", next);
      if (persist) {
        try {
          await updatePreferences({ theme: next });
        } catch {
          // Keep visual theme responsive
        }
      }
    },
    [updatePreferences]
  );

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

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return ctx;
}
