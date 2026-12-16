import type { ClientScriptElement } from "./types";

export interface LocalScreenplayDraft {
  screenplayId: string;
  title: string;
  elements: ClientScriptElement[];
  baseUpdatedAt: string;
  savedLocallyAt: number;
}

const DB_NAME = "script_studio_offline_db";
const STORE_NAME = "screenplay_drafts";
const FALLBACK_PREFIX = "script_studio_sp_draft_";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "screenplayId" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveLocalScreenplayDraft(
  draft: LocalScreenplayDraft
): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(draft);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    try {
      localStorage.setItem(
        `${FALLBACK_PREFIX}${draft.screenplayId}`,
        JSON.stringify(draft)
      );
    } catch {
      // ignore storage quota errors
    }
  }
}

export async function loadLocalScreenplayDraft(
  screenplayId: string
): Promise<LocalScreenplayDraft | null> {
  try {
    const db = await openDb();
    const result = await new Promise<LocalScreenplayDraft | null>(
      (resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).get(screenplayId);
        req.onsuccess = () =>
          resolve((req.result as LocalScreenplayDraft | undefined) ?? null);
        req.onerror = () => reject(req.error);
      }
    );
    db.close();
    if (result) return result;
  } catch {
    // fallback below
  }

  try {
    const raw = localStorage.getItem(`${FALLBACK_PREFIX}${screenplayId}`);
    return raw ? (JSON.parse(raw) as LocalScreenplayDraft) : null;
  } catch {
    return null;
  }
}

export async function clearLocalScreenplayDraft(
  screenplayId: string
): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(screenplayId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }

  try {
    localStorage.removeItem(`${FALLBACK_PREFIX}${screenplayId}`);
  } catch {
    // ignore
  }
}
