import { useEffect, useState } from "react";
import { BRAND_CONFIG } from "@shared/config/brand";
import type {
  PingResponse,
  SecurityStatusResponse,
  SystemInfoResponse,
} from "@shared/contracts/system.contract";

interface FoundationState {
  loading: boolean;
  error: string | null;
  ping: PingResponse | null;
  info: SystemInfoResponse | null;
  security: SecurityStatusResponse | null;
  rendererSandboxCheck: {
    requireUndefined: boolean;
    processUndefined: boolean;
  };
}

export function App() {
  const [state, setState] = useState<FoundationState>({
    loading: true,
    error: null,
    ping: null,
    info: null,
    security: null,
    rendererSandboxCheck: {
      requireUndefined: typeof (window as unknown as { require?: unknown }).require === "undefined",
      processUndefined: typeof (window as unknown as { process?: unknown }).process === "undefined",
    },
  });

  useEffect(() => {
    let active = true;

    async function loadFoundationStatus() {
      try {
        const [pingRes, infoRes, secRes] = await Promise.all([
          window.scriptStudio.system.ping({ clientSentAt: Date.now() }),
          window.scriptStudio.system.getInfo(),
          window.scriptStudio.system.getSecurityStatus(),
        ]);

        if (!active) return;

        if (!pingRes.ok || !infoRes.ok || !secRes.ok) {
          const msg =
            (!pingRes.ok && pingRes.error.message) ||
            (!infoRes.ok && infoRes.error.message) ||
            (!secRes.ok && secRes.error.message) ||
            "IPC call failed";
          setState((prev) => ({ ...prev, loading: false, error: msg }));
          return;
        }

        setState((prev) => ({
          ...prev,
          loading: false,
          error: null,
          ping: pingRes.data,
          info: infoRes.data,
          security: secRes.data,
        }));
      } catch (err) {
        if (!active) return;
        setState((prev) => ({
          ...prev,
          loading: false,
          error: err instanceof Error ? err.message : String(err),
        }));
      }
    }

    void loadFoundationStatus();
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <header className="mb-8 border-b border-[var(--border-subtle)] pb-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--text-muted)]">
              Phase 1 · Electron Foundation
            </p>
            <h1 className="mt-1 text-2xl font-semibold text-[var(--text-primary)]">
              {BRAND_CONFIG.productName} Desktop v{BRAND_CONFIG.version}
            </h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Human-first · Zero-AI · Local-first · Bilingual VI/EN
            </p>
          </div>
          <span
            className="rounded-full px-3 py-1 text-xs font-medium"
            style={{
              backgroundColor: state.error
                ? "var(--status-danger-bg)"
                : "var(--status-saved-bg)",
              color: state.error ? "var(--status-danger)" : "var(--status-saved)",
            }}
          >
            {state.loading ? "Checking IPC..." : state.error ? "IPC Error" : "IPC & SQLite Ready"}
          </span>
        </div>
      </header>

      {state.error && (
        <div
          className="mb-6 rounded-lg border p-4 text-sm"
          style={{
            borderColor: "var(--status-danger)",
            backgroundColor: "var(--status-danger-bg)",
            color: "var(--status-danger)",
          }}
        >
          {state.error}
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
            Runtime & SQLite Native
          </h2>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-[var(--text-muted)]">Platform / Arch</dt>
              <dd className="font-mono">
                {state.info ? `${state.info.platform} (${state.info.arch})` : "..."}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--text-muted)]">Electron / Node</dt>
              <dd className="font-mono">
                {state.info
                  ? `v${state.info.electronVersion} / v${state.info.nodeVersion}`
                  : "..."}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--text-muted)]">better-sqlite3</dt>
              <dd className="font-mono">
                {state.info
                  ? state.info.sqliteNativeReady
                    ? `OK (SQLite ${state.info.sqliteVersion})`
                    : `Error: ${state.info.sqliteError}`
                  : "..."}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--text-muted)]">IPC Ping</dt>
              <dd className="font-mono">
                {state.ping
                  ? `pong (${state.ping.roundTripHintMs ?? 0} ms)`
                  : "..."}
              </dd>
            </div>
          </dl>
        </section>

        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
            Security & Sandbox Isolation
          </h2>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-[var(--text-muted)]">contextIsolation</dt>
              <dd className="font-mono">{String(state.security?.contextIsolation ?? "...")}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--text-muted)]">nodeIntegration</dt>
              <dd className="font-mono">{String(state.security?.nodeIntegration ?? "...")}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--text-muted)]">sandbox</dt>
              <dd className="font-mono">{String(state.security?.sandbox ?? "...")}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--text-muted)]">window.require / process</dt>
              <dd className="font-mono">
                {state.rendererSandboxCheck.requireUndefined &&
                state.rendererSandboxCheck.processUndefined
                  ? "undefined (isolated)"
                  : "EXPOSED"}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--text-muted)]">Allowlisted IPC Channels</dt>
              <dd className="font-mono">{state.security?.allowedChannelCount ?? "..."}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs md:col-span-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
            Bundled Offline Unicode Fonts ({state.info?.bundledFonts.length ?? 0} files)
          </h2>
          <p className="mt-2 text-xs text-[var(--text-muted)] font-mono break-all">
            {state.info?.bundledFontsDir ?? "..."}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {state.info?.bundledFonts.map((font) => (
              <span
                key={font}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2.5 py-1 text-xs font-mono"
              >
                {font}
              </span>
            ))}
          </div>
          <div className="mt-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-sm">
            <p className="font-mono">
              NỘI. PHÒNG VIẾT KỊCH BẢN — ĐÊM: Tiếng Việt đầy đủ dấu (ă, â, đ, ê, ô, ơ, ư, ắ, ặ, ữ, ệ).
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
