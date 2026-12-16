import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const distDir = path.resolve(process.cwd(), "dist");
if (!fs.existsSync(distDir)) {
  console.error(`dist directory not found: ${distDir}`);
  process.exit(1);
}

const RELEASE_EXTENSIONS = new Set([".dmg", ".zip", ".exe", ".blockmap"]);

const entries = fs
  .readdirSync(distDir, { withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => entry.name)
  .filter((name) => {
    const ext = path.extname(name).toLowerCase();
    return RELEASE_EXTENSIONS.has(ext);
  })
  .sort();

if (entries.length === 0) {
  console.error(`No release artifacts (.dmg, .zip, .exe, .blockmap) found in ${distDir}`);
  process.exit(1);
}

const lines = [];
for (const fileName of entries) {
  const fullPath = path.join(distDir, fileName);
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(fullPath));
  const digest = hash.digest("hex");
  lines.push(`${digest}  ${fileName}`);
}

const outPath = path.join(distDir, "SHA256SUMS.txt");
const tmpPath = `${outPath}.${process.pid}.tmp`;
fs.writeFileSync(tmpPath, lines.join("\n") + "\n", "utf-8");
fs.renameSync(tmpPath, outPath);

console.log(`Generated ${outPath}:`);
for (const line of lines) {
  console.log(`  ${line}`);
}
