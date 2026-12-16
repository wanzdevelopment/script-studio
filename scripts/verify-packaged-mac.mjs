import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const appBundleDir = path.resolve(process.cwd(), "dist", "mac", "Script Studio.app");
const binaryPath = path.join(appBundleDir, "Contents", "MacOS", "Script Studio");
const resourcesDir = path.join(appBundleDir, "Contents", "Resources");

function assertExists(targetPath, label) {
  if (!fs.existsSync(targetPath)) {
    throw new Error(`Missing packaged artifact (${label}): ${targetPath}`);
  }
}

assertExists(appBundleDir, ".app bundle");
assertExists(binaryPath, "macOS executable");
assertExists(path.join(resourcesDir, "app.asar"), "app.asar");
const prebuildSqlite = path.join(
  resourcesDir,
  "app.asar.unpacked",
  "node_modules",
  "better-sqlite3",
  "prebuilds",
  "darwin-x64.node"
);
const compiledSqlite = path.join(
  resourcesDir,
  "app.asar.unpacked",
  "node_modules",
  "better-sqlite3",
  "build",
  "Release",
  "better_sqlite3.node"
);
if (!fs.existsSync(prebuildSqlite) && !fs.existsSync(compiledSqlite)) {
  throw new Error(
    `Missing unpacked better-sqlite3 native addon in app.asar.unpacked (checked ${prebuildSqlite} and ${compiledSqlite})`
  );
}
assertExists(
  path.join(resourcesDir, "migrations", "0001_initial_schema.sql"),
  "initial SQLite migration"
);

const fontsDir = path.join(resourcesDir, "fonts");
assertExists(fontsDir, "bundled fonts directory");
const ttfFiles = fs
  .readdirSync(fontsDir)
  .filter((f) => f.toLowerCase().endsWith(".ttf"))
  .sort();
if (ttfFiles.length !== 14) {
  throw new Error(
    `Expected 14 bundled .ttf fonts inside app Resources/fonts, found ${ttfFiles.length}`
  );
}

console.log(
  `[PackageCheck] Verified bundle structure, native SQLite addon, migrations, and ${ttfFiles.length} fonts.`
);

function runPackagedMode(modeFlag, extraArgs = []) {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ss-pkg-verify-"));
  const userDataDir = path.join(tempRoot, "userData");
  const vaultDir = path.join(tempRoot, "vault");
  fs.mkdirSync(userDataDir, { recursive: true });
  fs.mkdirSync(vaultDir, { recursive: true });

  const childEnv = { ...process.env };
  delete childEnv.ELECTRON_RUN_AS_NODE;

  try {
    const result = spawnSync(
      binaryPath,
      [
        modeFlag,
        `--user-data-dir=${userDataDir}`,
        `--e2e-vault=${vaultDir}`,
        ...extraArgs,
      ],
      {
        cwd: process.cwd(),
        env: childEnv,
        encoding: "utf-8",
        timeout: 60000,
      }
    );

    if (result.error) {
      throw result.error;
    }
    if (result.status !== 0) {
      console.error(result.stdout);
      console.error(result.stderr);
      throw new Error(
        `Packaged binary exited with status ${result.status} for ${modeFlag}`
      );
    }

    return result.stdout ?? "";
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

const smokeOut = runPackagedMode("--smoke-test");
const smokeMatch = smokeOut.match(/\{\s*"smokeTestPassed":[\s\S]*\}/);
if (!smokeMatch) {
  console.error(smokeOut);
  throw new Error("Could not parse --smoke-test JSON output from packaged app.");
}
const smokeJson = JSON.parse(smokeMatch[0]);
if (
  smokeJson.smokeTestPassed !== true ||
  smokeJson.report?.infoRes?.data?.isPackaged !== true
) {
  console.error(smokeJson);
  throw new Error("Packaged app --smoke-test did not report passed with isPackaged=true.");
}
console.log(
  `[PackageCheck] Packaged --smoke-test PASSED (isPackaged=true, sqlite=${smokeJson.report.infoRes.data.sqliteVersion}, channels=${smokeJson.report.secRes.data.allowedChannelCount}).`
);

const e2eOut = runPackagedMode("--e2e-test");
const e2eMatch = e2eOut.match(/\{\s*"e2ePassed":[\s\S]*\}/);
if (!e2eMatch) {
  console.error(e2eOut);
  throw new Error("Could not parse --e2e-test JSON output from packaged app.");
}
const e2eJson = JSON.parse(e2eMatch[0]);
if (e2eJson.e2ePassed !== true) {
  console.error(e2eJson);
  throw new Error("Packaged app --e2e-test failed.");
}
console.log("[PackageCheck] Packaged --e2e-test PASSED (all E2E checks true).");
