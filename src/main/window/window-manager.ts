import path from "node:path";
import { pathToFileURL } from "node:url";
import { app, BrowserWindow, screen, session, shell } from "electron";
import { BRAND_CONFIG } from "@shared/config/brand";
import type { WindowBounds } from "@shared/contracts/app-config.contract";
import { getAppConfigStore } from "@main/infrastructure/app-config-store";
import { logger } from "@main/infrastructure/logger";

export const MAIN_WINDOW_SECURITY_FLAGS = {
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  webSecurity: true,
  webviewTag: false,
} as const;

let cspHookInstalled = false;

export function buildContentSecurityPolicy(isDevServer: boolean): string {
  if (isDevServer) {
    return [
      "default-src 'self' http://localhost:*",
      "script-src 'self' 'unsafe-inline' http://localhost:*",
      "style-src 'self' 'unsafe-inline' http://localhost:*",
      "font-src 'self' data: http://localhost:*",
      "img-src 'self' ss-asset: data: http://localhost:*",
      "connect-src 'self' http://localhost:* ws://localhost:*",
      "object-src 'none'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
    ].join("; ");
  }

  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "img-src 'self' ss-asset: data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join("; ");
}

function installSecurityHeaders(): void {
  if (cspHookInstalled) return;
  cspHookInstalled = true;

  const isDevServer = !app.isPackaged && Boolean(process.env["ELECTRON_RENDERER_URL"]);
  const cspHeader = buildContentSecurityPolicy(isDevServer);

  session.defaultSession.setPermissionRequestHandler(
    (_webContents, _permission, callback) => {
      callback(false);
    }
  );

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const responseHeaders = { ...(details.responseHeaders ?? {}) };
    responseHeaders["Content-Security-Policy"] = [cspHeader];
    responseHeaders["X-Content-Type-Options"] = ["nosniff"];
    callback({ responseHeaders });
  });
}

export function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function isAllowedNavigationTarget(
  targetUrl: string,
  rendererFileUrl: string,
  devServerUrl?: string
): boolean {
  if (devServerUrl && devServerUrl.trim().length > 0) {
    try {
      const targetParsed = new URL(targetUrl);
      const devParsed = new URL(devServerUrl);
      if (targetParsed.origin === devParsed.origin) {
        return true;
      }
    } catch {
      // Reject malformed URLs
    }
  }

  return (
    targetUrl === rendererFileUrl ||
    targetUrl.startsWith(`${rendererFileUrl}#`) ||
    targetUrl.startsWith(`${rendererFileUrl}?`)
  );
}

function getSafeInitialBounds(stored?: WindowBounds): {
  width: number;
  height: number;
  x?: number;
  y?: number;
  isMaximized?: boolean;
} {
  const fallback = { width: 1320, height: 860 };
  if (!stored) return fallback;

  const width = Math.max(960, stored.width);
  const height = Math.max(640, stored.height);

  if (typeof stored.x === "number" && typeof stored.y === "number") {
    const displays = screen.getAllDisplays();
    const visible = displays.some((display) => {
      const area = display.workArea;
      return (
        stored.x! < area.x + area.width - 80 &&
        stored.x! + width > area.x + 80 &&
        stored.y! < area.y + area.height - 80 &&
        stored.y! + height > area.y + 80
      );
    });
    if (visible) {
      return {
        width,
        height,
        x: stored.x,
        y: stored.y,
        isMaximized: stored.isMaximized,
      };
    }
  }

  return { width, height, isMaximized: stored.isMaximized };
}

export function createMainWindow(options?: {
  show?: boolean;
  persistBounds?: boolean;
}): BrowserWindow {
  installSecurityHeaders();

  const preloadPath = path.join(__dirname, "../preload/index.js");
  const showWindow = options?.show ?? true;
  const persistBounds = options?.persistBounds ?? true;

  const configStore = getAppConfigStore();
  const initialConfig = configStore.getConfig();
  const safeBounds = getSafeInitialBounds(initialConfig.windowBounds);

  const win = new BrowserWindow({
    width: safeBounds.width,
    height: safeBounds.height,
    x: safeBounds.x,
    y: safeBounds.y,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: BRAND_CONFIG.productName,
    backgroundColor: initialConfig.theme === "dark" ? "#141416" : "#f7f6f2",
    webPreferences: {
      preload: preloadPath,
      contextIsolation: MAIN_WINDOW_SECURITY_FLAGS.contextIsolation,
      nodeIntegration: MAIN_WINDOW_SECURITY_FLAGS.nodeIntegration,
      sandbox: MAIN_WINDOW_SECURITY_FLAGS.sandbox,
      webSecurity: MAIN_WINDOW_SECURITY_FLAGS.webSecurity,
      webviewTag: MAIN_WINDOW_SECURITY_FLAGS.webviewTag,
      allowRunningInsecureContent: false,
      spellcheck: true,
    },
  });

  if (persistBounds) {
    let saveTimer: ReturnType<typeof setTimeout> | null = null;

    const persistCurrentBounds = () => {
      if (win.isDestroyed()) return;
      const isMaximized = win.isMaximized();
      const rect = isMaximized ? win.getNormalBounds() : win.getBounds();
      configStore.saveWindowBounds({
        width: rect.width,
        height: rect.height,
        x: rect.x,
        y: rect.y,
        isMaximized,
      });
    };

    const scheduleSave = () => {
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(persistCurrentBounds, 250);
    };

    win.on("resize", scheduleSave);
    win.on("move", scheduleSave);
    win.on("close", () => {
      if (saveTimer) clearTimeout(saveTimer);
      persistCurrentBounds();
    });
  }

  win.once("ready-to-show", () => {
    if (safeBounds.isMaximized) {
      win.maximize();
    }
    if (showWindow) {
      win.show();
    }
  });

  const rendererHtmlPath = path.join(__dirname, "../renderer/index.html");
  const rendererFileUrl = pathToFileURL(rendererHtmlPath).href;

  // Prevent in-app navigation to arbitrary URLs or unrelated local files
  win.webContents.on("will-navigate", (event, targetUrl) => {
    const devUrl = process.env["ELECTRON_RENDERER_URL"];
    if (!isAllowedNavigationTarget(targetUrl, rendererFileUrl, devUrl)) {
      event.preventDefault();
      logger.warn("Security", `Blocked unexpected navigation to: ${targetUrl}`);
    }
  });

  win.webContents.on("will-attach-webview", (event) => {
    event.preventDefault();
    logger.warn("Security", "Blocked webview attachment attempt");
  });

  // Route external links safely to OS default browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) {
      void shell.openExternal(url);
    } else {
      logger.warn("Security", `Blocked window.open for URL: ${url}`);
    }
    return { action: "deny" };
  });

  const devServerUrl = process.env["ELECTRON_RENDERER_URL"];
  if (!app.isPackaged && devServerUrl) {
    void win.loadURL(devServerUrl);
  } else {
    void win.loadFile(rendererHtmlPath);
  }

  return win;
}
