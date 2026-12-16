import fs from "node:fs";
import path from "node:path";

const PLACEHOLDER_SECRET =
  "replace-with-a-64-character-cryptographically-random-hex-secret";

function loadDotEnv(envPath) {
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf-8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

function main() {
  const root = process.cwd();
  loadDotEnv(path.join(root, ".env"));

  const requireBuild = process.argv.includes("--require-build");
  const errors = [];

  const dbUrl = (process.env.DATABASE_URL || "").trim();
  if (!dbUrl) {
    errors.push("DATABASE_URL is not set.");
  }

  const secret = (process.env.SESSION_SECRET || "").trim();
  if (!secret || secret.length < 32) {
    errors.push("SESSION_SECRET must be at least 32 characters long.");
  } else if (secret === PLACEHOLDER_SECRET || secret.includes("replace-with")) {
    errors.push(
      "SESSION_SECRET is still using a placeholder value. Generate a real random secret."
    );
  }

  const storageDir = path.resolve(
    root,
    (process.env.STORAGE_DIR || "./storage/uploads").trim()
  );
  try {
    fs.mkdirSync(storageDir, { recursive: true });
    const probe = path.join(storageDir, `.write-test-${process.pid}`);
    fs.writeFileSync(probe, "ok", "utf-8");
    fs.unlinkSync(probe);
  } catch (err) {
    errors.push(
      `STORAGE_DIR (${storageDir}) is not writable: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  if (requireBuild) {
    const buildIdPath = path.join(root, ".next", "BUILD_ID");
    if (!fs.existsSync(buildIdPath)) {
      errors.push(
        "Missing production build (.next/BUILD_ID). Run `npm run prod:build` first."
      );
    }
  }

  if (errors.length > 0) {
    console.error("[preflight-prod] Production preflight FAILED:");
    for (const e of errors) {
      console.error(`  - ${e}`);
    }
    process.exit(1);
  }

  console.log("[preflight-prod] OK", {
    database: dbUrl.startsWith("file:") ? "sqlite" : "postgresql/external",
    storageDir,
    requireBuildChecked: requireBuild,
  });
}

main();
