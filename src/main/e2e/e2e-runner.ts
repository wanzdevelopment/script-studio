import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { app } from "electron";
import { installAssetProtocolHandler } from "@main/filesystem/asset-protocol";
import { registerAllIpcHandlers } from "@main/ipc/register-all";
import { vaultService } from "@main/services/vault.service";
import { createMainWindow } from "@main/window/window-manager";

function resolveE2eVaultPath(): { vaultPath: string; ownedTemp: boolean } {
  const arg = process.argv.find((a) => a.startsWith("--e2e-vault="));
  if (arg) {
    const raw = arg.slice("--e2e-vault=".length).trim();
    if (raw) {
      return { vaultPath: path.resolve(raw), ownedTemp: false };
    }
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-e2e-vault-"));
  return { vaultPath: dir, ownedTemp: true };
}

export async function runElectronE2eSuite(): Promise<void> {
  const { vaultPath, ownedTemp } = resolveE2eVaultPath();
  installAssetProtocolHandler(() => {
    const ctx = vaultService.getActiveContext();
    return ctx ? { db: ctx.db, assetsDir: ctx.paths.assetsDir } : null;
  });
  registerAllIpcHandlers();

  const win = createMainWindow({ show: false, persistBounds: false });
  const pageErrors: string[] = [];
  let rendererCrashed = false;
  let navigationBlocked = false;

  win.webContents.on("did-fail-load", (_e, code, desc, url) => {
    if (url.startsWith("https://example.com")) return;
    pageErrors.push(`did-fail-load(${code}): ${desc} [${url}]`);
  });

  win.webContents.on("render-process-gone", (_e, details) => {
    rendererCrashed = true;
    pageErrors.push(`render-process-gone: ${details.reason}`);
  });

  win.webContents.on("will-navigate", (event, targetUrl) => {
    if (targetUrl.startsWith("https://example.com") && event.defaultPrevented) {
      navigationBlocked = true;
    }
  });

  const timeout = setTimeout(() => {
    console.error("[E2E] Timed out after 45s.");
    vaultService.closeVault();
    if (ownedTemp) fs.rmSync(vaultPath, { recursive: true, force: true });
    app.exit(1);
  }, 45000);

  win.webContents.once("did-finish-load", async () => {
    try {
      const e2eResult = await win.webContents.executeJavaScript(`
        (async () => {
          const waitForText = (needle, maxMs = 4000) =>
            new Promise((resolve) => {
              const start = Date.now();
              const check = () => {
                const txt = document.getElementById("root")?.innerText ?? "";
                if (txt.includes(needle) || Date.now() - start > maxMs) {
                  resolve({ found: txt.includes(needle), sample: txt.slice(0, 120) });
                } else {
                  setTimeout(check, 50);
                }
              };
              check();
            });

          const initialRender = await waitForText("Script Studio");
          const api = window.scriptStudio;

          // 1. Isolation & Security flags
          const isolationOk =
            typeof window.require === "undefined" &&
            typeof window.process === "undefined" &&
            typeof window.module === "undefined" &&
            Boolean(api);

          const secRes = await api.system.getSecurityStatus();
          const secOk =
            secRes?.ok === true &&
            secRes.data.contextIsolation === true &&
            secRes.data.nodeIntegration === false &&
            secRes.data.sandbox === true &&
            secRes.data.webSecurity === true &&
            secRes.data.webviewTag === false &&
            secRes.data.cspEnforced === true &&
            secRes.data.allowedChannelCount === 103;

          // 2. ss-asset:// custom protocol checks
          let assetHostStatus = 0;
          let assetTraversalStatus = 0;
          try {
            const r1 = await fetch("ss-asset://other-host/att_123");
            assetHostStatus = r1.status;
          } catch {
            assetHostStatus = 403;
          }
          try {
            const r2 = await fetch("ss-asset://attachment/../../etc/passwd");
            assetTraversalStatus = r2.status;
          } catch {
            assetTraversalStatus = 400;
          }
          const assetHardeningOk =
            assetHostStatus === 403 &&
            (assetTraversalStatus === 400 || assetTraversalStatus === 404);

          // 3. Open Vault & navigate to Dashboard
          const vaultRes = await api.app.openVaultPath({ vaultPath: ${JSON.stringify(vaultPath)} });
          const vaultStatus = await api.vault.getStatus();
          window.location.hash = "#/dashboard";
          const dashboardRender = await waitForText("Script Studio");
          const vaultOk =
            vaultRes?.ok === true &&
            vaultStatus?.ok === true &&
            vaultStatus.data.isOpen === true &&
            vaultStatus.data.schemaVersion === 1 &&
            dashboardRender.found;

          // 4. Project + Screenplay + Dual Dialogue + Revision
          const projRes = await api.projects.create({
            title: "Phim E2E Test",
            projectType: "feature_film",
            scriptFormat: "vietnamese_custom",
            logline: "Kiểm thử toàn trình Electron.",
          });
          const projectId = projRes?.data?.id;
          const screenplayId = projRes?.data?.screenplays?.[0]?.id;

          const wsRes = await api.screenplays.get({ screenplayId });
          const firstElem = wsRes?.data?.elements?.[0];
          const saveRes = await api.screenplays.saveContent({
            screenplayId,
            elements: [
              {
                id: firstElem.id,
                type: "scene_heading",
                content: "NỘI. PHÒNG DỰNG - ĐÊM",
                sceneId: wsRes.data.scenes[0].id,
              },
              {
                id: "e2e-act-1",
                type: "action",
                content: "Ánh sáng màn hình dựng hắt lên bàn làm việc.",
              },
              {
                id: "e2e-char-l",
                type: "character",
                content: "MINH",
                dualDialogueGroupId: "dual-e2e-1",
                dualDialogueSide: "left",
              },
              {
                id: "e2e-dlg-l",
                type: "dialogue",
                content: "Mọi thứ đã đồng bộ xong.",
                dualDialogueGroupId: "dual-e2e-1",
                dualDialogueSide: "left",
              },
              {
                id: "e2e-char-r",
                type: "character",
                content: "LAN",
                dualDialogueGroupId: "dual-e2e-1",
                dualDialogueSide: "right",
              },
              {
                id: "e2e-dlg-r",
                type: "dialogue",
                content: "Kiểm tra lại bản sao lưu nhé.",
                dualDialogueGroupId: "dual-e2e-1",
                dualDialogueSide: "right",
              },
            ],
          });

          const verRes = await api.screenplays.createVersion({
            screenplayId,
            label: "Bản E2E v1",
            revisionColor: "blue",
            notes: "E2E version snapshot",
          });

          window.location.hash =
            "#/projects/" + projectId + "/screenplay/" + screenplayId;
          const editorRender = await waitForText("NỘI. PHÒNG DỰNG - ĐÊM");
          const screenplayOk =
            projRes?.ok === true &&
            Boolean(screenplayId) &&
            saveRes?.ok === true &&
            saveRes.data.conflict === false &&
            saveRes.data.workspace.screenplay.sceneCount >= 1 &&
            verRes?.ok === true &&
            editorRender.found;

          // 5. Characters & Continuity
          const charRes = await api.characters.create({
            projectId,
            name: "MINH",
            role: "protagonist",
          });
          const contRes = await api.continuity.create({
            projectId,
            title: "Đồng hồ đeo tay bên trái",
            category: "costume",
            severity: "medium",
            characterId: charRes?.data?.id,
          });
          const warnRes = await api.continuity.checkWarnings({ projectId });
          const characterContinuityOk =
            charRes?.ok === true &&
            contRes?.ok === true &&
            warnRes?.ok === true;

          // 6. Backup + Verify + Mutate + Full Restore
          const backupRes = await api.backups.create({
            backupType: "manual",
            notes: "E2E Snapshot",
            saveExternalCopy: false,
          });
          const backupId = backupRes?.data?.backup?.id;
          const verifyRes = await api.backups.verify({ backupId });

          await api.projects.update({
            id: projectId,
            title: "Phim Đã Bị Thay Đổi",
          });
          const restoreRes = await api.backups.restore({ backupId });
          const afterRestoreProj = await api.projects.get({ id: projectId });
          const backupRestoreOk =
            backupRes?.ok === true &&
            verifyRes?.ok === true &&
            verifyRes.data.ok === true &&
            verifyRes.data.dbIntegrityOk === true &&
            restoreRes?.ok === true &&
            restoreRes.data.ok === true &&
            Boolean(restoreRes.data.preRestoreBackup) &&
            afterRestoreProj?.ok === true &&
            afterRestoreProj.data.title === "Phim E2E Test";

          return {
            checks: {
              initialRender: initialRender.found,
              isolationOk,
              secOk,
              assetHardeningOk,
              vaultOk,
              screenplayOk,
              characterContinuityOk,
              backupRestoreOk,
            },
            details: {
              allowedChannelCount: secRes?.data?.allowedChannelCount,
              assetHostStatus,
              assetTraversalStatus,
              restoredTitle: afterRestoreProj?.data?.title,
            },
          };
        })()
      `);

      // 7. Test Main Process navigation guard blocks external navigation
      const urlBeforeNav = win.webContents.getURL();
      try {
        await win.webContents.executeJavaScript(
          `window.location.assign("https://example.com/")`
        );
      } catch {
        // Blocked navigation may reject executeJavaScript promise
      }
      await new Promise((r) => setTimeout(r, 250));
      const urlAfterNav = win.webContents.getURL();
      const willNavigateGuardOk =
        urlAfterNav === urlBeforeNav &&
        (navigationBlocked || urlAfterNav.startsWith("file://"));

      const checks = {
        ...e2eResult.checks,
        willNavigateGuardOk,
        zeroRendererErrors: !rendererCrashed && pageErrors.length === 0,
      };

      const e2ePassed = Object.values(checks).every((v) => v === true);
      console.log(
        JSON.stringify(
          {
            e2ePassed,
            checks,
            details: e2eResult.details,
            pageErrors,
          },
          null,
          2
        )
      );

      clearTimeout(timeout);
      vaultService.closeVault();
      if (ownedTemp) fs.rmSync(vaultPath, { recursive: true, force: true });
      win.destroy();
      app.exit(e2ePassed ? 0 : 1);
    } catch (err) {
      clearTimeout(timeout);
      console.error("[E2E] Suite failed:", err);
      vaultService.closeVault();
      if (ownedTemp) fs.rmSync(vaultPath, { recursive: true, force: true });
      win.destroy();
      app.exit(1);
    }
  });
}
