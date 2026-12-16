import { app, BrowserWindow, Menu, type MenuItemConstructorOptions } from "electron";
import { BRAND_CONFIG } from "@shared/config/brand";
import { IPC_EVENTS } from "@shared/constants/ipc-channels";
import type { MenuCommand } from "@shared/contracts/app-config.contract";

function sendMenuCommand(command: MenuCommand): void {
  const target =
    BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
  if (target && !target.isDestroyed()) {
    target.webContents.send(IPC_EVENTS.APP_MENU_COMMAND, command);
  }
}

export function installApplicationMenu(): void {
  const isMac = process.platform === "darwin";

  const template: MenuItemConstructorOptions[] = [
    ...(isMac
      ? ([
          {
            label: BRAND_CONFIG.productName,
            submenu: [
              { role: "about" },
              { type: "separator" },
              {
                label: "Settings...",
                accelerator: "CmdOrCtrl+,",
                click: () => sendMenuCommand({ type: "navigate", path: "/settings" }),
              },
              { type: "separator" },
              { role: "services" },
              { type: "separator" },
              { role: "hide" },
              { role: "hideOthers" },
              { role: "unhide" },
              { type: "separator" },
              { role: "quit" },
            ],
          },
        ] satisfies MenuItemConstructorOptions[])
      : []),
    {
      label: "File",
      submenu: [
        {
          label: "New Project",
          accelerator: "CmdOrCtrl+N",
          click: () => sendMenuCommand({ type: "navigate", path: "/projects/new" }),
        },
        {
          label: "Switch Vault...",
          accelerator: "CmdOrCtrl+O",
          click: () => sendMenuCommand({ type: "navigate", path: "/vault-setup" }),
        },
        { type: "separator" },
        ...(!isMac
          ? ([
              {
                label: "Settings",
                accelerator: "CmdOrCtrl+,",
                click: () => sendMenuCommand({ type: "navigate", path: "/settings" }),
              },
              { type: "separator" },
              { role: "quit" },
            ] satisfies MenuItemConstructorOptions[])
          : ([{ role: "close" }] satisfies MenuItemConstructorOptions[])),
      ],
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
    {
      label: "View",
      submenu: [
        {
          label: "Toggle Sidebar",
          accelerator: "CmdOrCtrl+\\",
          click: () => sendMenuCommand({ type: "toggle-sidebar" }),
        },
        {
          label: "Toggle Light / Dark Theme",
          accelerator: "CmdOrCtrl+Shift+D",
          click: () => sendMenuCommand({ type: "toggle-theme" }),
        },
        {
          label: "Switch Language (VI / EN)",
          accelerator: "CmdOrCtrl+Shift+L",
          click: () => sendMenuCommand({ type: "toggle-locale" }),
        },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
        ...(!app.isPackaged
          ? ([
              { type: "separator" },
              { role: "reload" },
              { role: "forceReload" },
              { role: "toggleDevTools" },
            ] satisfies MenuItemConstructorOptions[])
          : []),
      ],
    },
    {
      label: "Navigate",
      submenu: [
        {
          label: "Dashboard",
          accelerator: "CmdOrCtrl+1",
          click: () => sendMenuCommand({ type: "navigate", path: "/dashboard" }),
        },
        {
          label: "Projects",
          accelerator: "CmdOrCtrl+2",
          click: () => sendMenuCommand({ type: "navigate", path: "/projects" }),
        },
        {
          label: "Idea Bank",
          accelerator: "CmdOrCtrl+3",
          click: () => sendMenuCommand({ type: "navigate", path: "/ideas" }),
        },
        {
          label: "Documents",
          accelerator: "CmdOrCtrl+4",
          click: () => sendMenuCommand({ type: "navigate", path: "/documents" }),
        },
        {
          label: "Archive & Trash",
          accelerator: "CmdOrCtrl+5",
          click: () => sendMenuCommand({ type: "navigate", path: "/archive" }),
        },
        { type: "separator" },
        {
          label: "Global Search",
          accelerator: "CmdOrCtrl+K",
          click: () => sendMenuCommand({ type: "navigate", path: "/search" }),
        },
      ],
    },
    {
      role: "windowMenu",
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}
