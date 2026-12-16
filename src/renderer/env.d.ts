/// <reference types="vite/client" />
import type { ScriptStudioApi } from "../preload/index";

declare global {
  interface Window {
    scriptStudio: ScriptStudioApi;
  }
}
