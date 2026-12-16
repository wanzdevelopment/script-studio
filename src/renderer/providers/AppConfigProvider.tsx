import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type {
  AppConfigResponse,
  UpdateAppPreferencesInput,
} from "@shared/contracts/app-config.contract";
import { desktopApi } from "@renderer/api/client";

interface AppConfigContextValue {
  config: AppConfigResponse | null;
  loading: boolean;
  error: string | null;
  refreshConfig: () => Promise<void>;
  updatePreferences: (patch: UpdateAppPreferencesInput) => Promise<void>;
  selectVaultDirectory: () => Promise<string | null>;
  openVaultPath: (vaultPath: string) => Promise<void>;
}

const AppConfigContext = createContext<AppConfigContextValue | null>(null);

export function AppConfigProvider({ children }: { children: React.ReactNode }) {
  const [config, setConfig] = useState<AppConfigResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshConfig = useCallback(async () => {
    try {
      const next = await desktopApi.app.getConfig();
      setConfig(next);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshConfig();
  }, [refreshConfig]);

  const updatePreferences = useCallback(
    async (patch: UpdateAppPreferencesInput) => {
      const updated = await desktopApi.app.updatePreferences(patch);
      setConfig(updated);
    },
    []
  );

  const selectVaultDirectory = useCallback(async () => {
    const res = await desktopApi.app.selectVaultDirectory();
    if (res.canceled || !res.selectedPath) return null;
    return res.selectedPath;
  }, []);

  const openVaultPath = useCallback(async (vaultPath: string) => {
    const updated = await desktopApi.app.openVaultPath({ vaultPath });
    setConfig(updated);
  }, []);

  return (
    <AppConfigContext.Provider
      value={{
        config,
        loading,
        error,
        refreshConfig,
        updatePreferences,
        selectVaultDirectory,
        openVaultPath,
      }}
    >
      {children}
    </AppConfigContext.Provider>
  );
}

export function useAppConfig(): AppConfigContextValue {
  const ctx = useContext(AppConfigContext);
  if (!ctx) {
    throw new Error("useAppConfig must be used within AppConfigProvider");
  }
  return ctx;
}
