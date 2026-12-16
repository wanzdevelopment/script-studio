import fs from "node:fs";
import path from "node:path";
import { app } from "electron";

export type LogLevel = "INFO" | "WARN" | "ERROR";

class MainLogger {
  private logFilePath: string | null = null;

  private resolveLogFile(): string | null {
    if (this.logFilePath) return this.logFilePath;
    try {
      const logDir = path.join(app.getPath("userData"), "logs");
      fs.mkdirSync(logDir, { recursive: true });
      this.logFilePath = path.join(logDir, "main.log");
      return this.logFilePath;
    } catch {
      return null;
    }
  }

  private write(level: LogLevel, scope: string, message: string, meta?: unknown): void {
    const timestamp = new Date().toISOString();
    const metaText =
      meta !== undefined
        ? ` ${typeof meta === "string" ? meta : JSON.stringify(meta)}`
        : "";
    const line = `[${timestamp}] [${level}] [${scope}] ${message}${metaText}`;

    if (level === "ERROR") {
      console.error(line);
    } else if (level === "WARN") {
      console.warn(line);
    } else if (!app.isPackaged) {
      console.log(line);
    }

    const file = this.resolveLogFile();
    if (file) {
      try {
        fs.appendFileSync(file, `${line}\n`, "utf-8");
      } catch {
        // Avoid crashing on log write failures
      }
    }
  }

  info(scope: string, message: string, meta?: unknown): void {
    this.write("INFO", scope, message, meta);
  }

  warn(scope: string, message: string, meta?: unknown): void {
    this.write("WARN", scope, message, meta);
  }

  error(scope: string, message: string, meta?: unknown): void {
    this.write("ERROR", scope, message, meta);
  }
}

export const logger = new MainLogger();
