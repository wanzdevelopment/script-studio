import { spawn } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const electronBin = require("electron");

const rootDir = process.cwd();
const mainEntry = path.join(rootDir, "out", "main", "index.js");

if (!fs.existsSync(mainEntry)) {
  console.error(
    `Built Electron entry not found at ${mainEntry}. Run "npm run build" first.`
  );
  process.exit(1);
}

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "script-studio-e2e-"));
const userDataDir = path.join(tempRoot, "userData");
const vaultDir = path.join(tempRoot, "vault");
fs.mkdirSync(userDataDir, { recursive: true });
fs.mkdirSync(vaultDir, { recursive: true });

const childEnv = { ...process.env };
delete childEnv.ELECTRON_RUN_AS_NODE;

const child = spawn(
  electronBin,
  [
    mainEntry,
    "--e2e-test",
    `--user-data-dir=${userDataDir}`,
    `--e2e-vault=${vaultDir}`,
  ],
  {
    cwd: rootDir,
    env: childEnv,
    stdio: "inherit",
  }
);

const timer = setTimeout(() => {
  console.error("[E2E Runner] Process timed out after 60s, killing child.");
  child.kill("SIGKILL");
}, 60000);

child.on("exit", (code, signal) => {
  clearTimeout(timer);
  try {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  } catch {
    // Ignore cleanup errors on exit
  }
  if (signal) {
    console.error(`[E2E Runner] Electron terminated by signal ${signal}`);
    process.exit(1);
  }
  process.exit(code ?? 1);
});

child.on("error", (err) => {
  clearTimeout(timer);
  console.error("[E2E Runner] Failed to launch Electron:", err);
  try {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  } catch {
    // Ignore cleanup errors
  }
  process.exit(1);
});
