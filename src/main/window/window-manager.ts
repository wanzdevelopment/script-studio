import path from "node:path";
import { app, BrowserWindow, session, shell } from "electron";
import { BRAND_CONFIG } from "@shared/config/brand";
import { logger } from "@main/infrastructure/logger";

export const MAIN_WINDOW_SECURITY_FLAGS = {
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  webSecurity: true,
  webviewTag: false,
} as const;

let cspHookInstalled = false;

function buildContentSecurityPolicy(isDevServer: boolean): string {
  if (isDevServer) {
    return [
      "default-src 'self' http://localhost:*",
      "script-src 'self' 'unsafe-inline' http://localhost:*",
      "style-src 'self' 'unsafe-inline' http://localhost:*",
      "font-src 'self' data: http://localhost:*",
      "img-src 'self' data: http://localhost:*",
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
    "img-src 'self' data:",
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

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const responseHeaders = { ...(details.responseHeaders ?? {}) };
    responseHeaders["Content-Security-Policy"] = [cspHeader];
    responseHeaders["X-Content-Type-Options"] = ["nosniff"];
    callback({ responseHeaders });
  });
}

function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function createMainWindow(options?: { show?: boolean }): BrowserWindow {
  installSecurityHeaders();

  const preloadPath = path.join(__dirname, "../preload/index.js");
  const showWindow = options?.show ?? true;

  const win = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: BRAND_CONFIG.productName,
    backgroundColor: "#f7f6f2",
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

  win.once("ready-to-show", () => {
    if (showWindow) {
      win.show();
    }
  });

  // Prevent in-app navigation to arbitrary external URLs
  win.webContents.on("will-navigate", (event, targetUrl) => {
    const devUrl = process.env["ELECTRON_RENDERER_URL"];
    const isAllowedDev = devUrl ? targetUrl.startsWith(devUrl) : false;
    const isAllowedLocalFile = targetUrl.startsWith("file://");
    if (!isAllowedDev && !isAllowedLocalFile) {
      event.preventDefault();
      logger.warn("Security", `Blocked unexpected navigation to: ${targetUrl}`);
    }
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
    void win.loadFile(path.join(__dirname, "../renderer/index.html"));
  }

  return win;
}
