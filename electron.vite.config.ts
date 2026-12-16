import path from "node:path";
import { defineConfig } from "electron-vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  main: {
    resolve: {
      alias: {
        "@shared": path.resolve(__dirname, "src/shared"),
        "@main": path.resolve(__dirname, "src/main"),
      },
    },
    build: {
      rollupOptions: {
        external: ["better-sqlite3"],
      },
    },
  },
  preload: {
    resolve: {
      alias: {
        "@shared": path.resolve(__dirname, "src/shared"),
      },
    },
    build: {
      rollupOptions: {
        output: {
          // Preload scripts with sandbox: true must be CommonJS
          format: "cjs",
          entryFileNames: "index.js",
        },
      },
    },
  },
  renderer: {
    root: path.resolve(__dirname, "src/renderer"),
    resolve: {
      alias: {
        "@shared": path.resolve(__dirname, "src/shared"),
        "@renderer": path.resolve(__dirname, "src/renderer"),
        "@fonts": path.resolve(__dirname, "resources/fonts"),
      },
    },
    plugins: [react(), tailwindcss()],
  },
});
