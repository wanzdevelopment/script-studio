import fs from "node:fs";
import path from "node:path";
import { app } from "electron";

export function resolveBundledFontsDir(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, "fonts");
  }

  const candidates = [
    path.resolve(app.getAppPath(), "resources", "fonts"),
    path.resolve(__dirname, "../../resources/fonts"),
    path.resolve(process.cwd(), "resources", "fonts"),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return candidates[0];
}

export function listBundledFonts(): { dir: string; files: string[] } {
  const dir = resolveBundledFontsDir();
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    const files = entries
      .filter((entry) => entry.isFile() && /\.(ttf|otf|woff2)$/i.test(entry.name))
      .map((entry) => entry.name)
      .sort();
    return { dir, files };
  } catch {
    return { dir, files: [] };
  }
}
