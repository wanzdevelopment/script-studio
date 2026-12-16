import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { parseAssetProtocolUrl } from "@main/filesystem/asset-protocol";
import { resolveSafeAssetPath } from "@main/filesystem/asset-storage";
import {
  buildContentSecurityPolicy,
  isAllowedNavigationTarget,
  isSafeExternalUrl,
  MAIN_WINDOW_SECURITY_FLAGS,
} from "@main/window/window-manager";

vi.mock("electron", () => ({
  app: {
    isPackaged: false,
    getPath: () => "/tmp/script-studio-security-test",
  },
  BrowserWindow: vi.fn(),
  screen: {
    getAllDisplays: () => [],
  },
  session: {
    defaultSession: {
      setPermissionRequestHandler: vi.fn(),
      webRequest: {
        onHeadersReceived: vi.fn(),
      },
    },
  },
  shell: {
    openExternal: vi.fn(),
  },
  protocol: {
    registerSchemesAsPrivileged: vi.fn(),
    handle: vi.fn(),
  },
}));

describe("Security Hardening & Isolation Policies", () => {
  it("enforces strict Electron BrowserWindow security flags", () => {
    expect(MAIN_WINDOW_SECURITY_FLAGS).toEqual({
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      webviewTag: false,
    });
  });

  it("produces strict production CSP without unsafe script execution", () => {
    const prodCsp = buildContentSecurityPolicy(false);
    expect(prodCsp).toContain("default-src 'self'");
    expect(prodCsp).toContain("script-src 'self'");
    expect(prodCsp).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(prodCsp).toContain("img-src 'self' ss-asset: data:");
    expect(prodCsp).toContain("object-src 'none'");
    expect(prodCsp).toContain("base-uri 'none'");
    expect(prodCsp).toContain("frame-ancestors 'none'");
  });

  it("allows only http/https external links for shell.openExternal", () => {
    expect(isSafeExternalUrl("https://example.com/docs")).toBe(true);
    expect(isSafeExternalUrl("http://localhost:3000")).toBe(true);
    expect(isSafeExternalUrl("file:///etc/passwd")).toBe(false);
    expect(isSafeExternalUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeExternalUrl("smb://fileserver/share")).toBe(false);
    expect(isSafeExternalUrl("data:text/html,<script>alert(1)</script>")).toBe(
      false
    );
    expect(isSafeExternalUrl("not-a-valid-url")).toBe(false);
  });

  it("restricts in-app will-navigate to renderer HTML entry or dev origin only", () => {
    const rendererUrl = "file:///Applications/Script%20Studio/renderer/index.html";
    expect(isAllowedNavigationTarget(rendererUrl, rendererUrl)).toBe(true);
    expect(
      isAllowedNavigationTarget(`${rendererUrl}#/dashboard`, rendererUrl)
    ).toBe(true);
    expect(
      isAllowedNavigationTarget(`${rendererUrl}?lang=vi#/projects`, rendererUrl)
    ).toBe(true);

    // Block arbitrary local files, external URLs, and scripts
    expect(isAllowedNavigationTarget("file:///etc/passwd", rendererUrl)).toBe(
      false
    );
    expect(
      isAllowedNavigationTarget("file:///C:/Windows/win.ini", rendererUrl)
    ).toBe(false);
    expect(
      isAllowedNavigationTarget(
        "file:///Applications/Script%20Studio/renderer/other.html",
        rendererUrl
      )
    ).toBe(false);
    expect(isAllowedNavigationTarget("https://evil.example", rendererUrl)).toBe(
      false
    );
    expect(isAllowedNavigationTarget("javascript:void(0)", rendererUrl)).toBe(
      false
    );

    // Dev server origin allowed only when devServerUrl matches origin
    expect(
      isAllowedNavigationTarget(
        "http://localhost:5173/#/projects",
        rendererUrl,
        "http://localhost:5173"
      )
    ).toBe(true);
    expect(
      isAllowedNavigationTarget(
        "http://localhost:9999/",
        rendererUrl,
        "http://localhost:5173"
      )
    ).toBe(false);
  });

  it("blocks path traversal, nested paths, and foreign hosts on ss-asset:// protocol", () => {
    expect(parseAssetProtocolUrl("ss-asset://attachment/att_123-abc")).toEqual({
      ok: true,
      attachmentId: "att_123-abc",
    });

    expect(parseAssetProtocolUrl("ss-asset://evilhost/att_123")).toMatchObject({
      ok: false,
      status: 403,
    });
    expect(
      parseAssetProtocolUrl("https://attachment/att_123")
    ).toMatchObject({ ok: false, status: 403 });

    expect(
      parseAssetProtocolUrl("ss-asset://attachment/../../etc/passwd")
    ).toMatchObject({ ok: false, status: 400 });
    expect(
      parseAssetProtocolUrl("ss-asset://attachment/%2e%2e%2fsecret")
    ).toMatchObject({ ok: false, status: 400 });
    expect(parseAssetProtocolUrl("ss-asset://attachment/a/b")).toMatchObject({
      ok: false,
      status: 400,
    });
    expect(parseAssetProtocolUrl("ss-asset://attachment/")).toMatchObject({
      ok: false,
      status: 400,
    });
  });

  it("keeps resolveSafeAssetPath strictly inside vault assets directory", () => {
    const assetsDir = path.resolve("/tmp/ss-vault/assets");
    const safe = resolveSafeAssetPath(assetsDir, "ws_1/poster.png");
    expect(safe.startsWith(assetsDir + path.sep)).toBe(true);

    expect(() => resolveSafeAssetPath(assetsDir, "../secret.txt")).toThrow();
    expect(() => resolveSafeAssetPath(assetsDir, "/etc/passwd")).toThrow();
    expect(() => resolveSafeAssetPath(assetsDir, "ws_1/\0bad.png")).toThrow();
  });
});
