"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Download,
  Eye,
  FileText,
  GitCompare,
  History,
  Keyboard,
  Languages,
  Maximize2,
  Minimize2,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Redo2,
  Save,
  ScrollText,
  Search,
  Sliders,
  Sun,
  Undo2,
  Upload,
} from "lucide-react";
import { ExportModal } from "@/components/io/ExportModal";
import { ImportScreenplayModal } from "@/components/io/ImportScreenplayModal";
import { useI18n } from "@/components/providers/I18nProvider";
import { useTheme } from "@/components/providers/ThemeProvider";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { SaveStatusBadge, type SaveState } from "@/components/ui/SaveStatusBadge";
import type {
  EditorShortcuts,
  ScriptElementType,
} from "@/lib/domain/enums";
import {
  detectElementTypeFromText,
  getNextElementOnEnter,
  getNextElementOnTab,
} from "@/lib/screenplay/formatting";
import {
  clearLocalScreenplayDraft,
  loadLocalScreenplayDraft,
  saveLocalScreenplayDraft,
  type LocalScreenplayDraft,
} from "@/lib/screenplay/offline-store";
import { paginateScreenplay } from "@/lib/screenplay/pagination";
import { parsePastedTextToElements } from "@/lib/screenplay/parser";
import type {
  ClientScene,
  ClientScriptElement,
  ScreenplaySettingsResolved,
} from "@/lib/screenplay/types";
import { FindReplaceBar } from "./FindReplaceBar";
import { FormatSettingsDrawer } from "./FormatSettingsDrawer";
import { RevisionsModal, type ScreenplayVersionMeta } from "./RevisionsModal";
import { SceneInspector } from "./SceneInspector";
import { SceneNavigator } from "./SceneNavigator";
import { ScreenplayCanvas } from "./ScreenplayCanvas";
import { ScriptCompareModal } from "./ScriptCompareModal";
import { ShortcutsModal } from "./ShortcutsModal";

export interface InitialScreenplayWorkspaceData {
  screenplay: {
    id: string;
    projectId: string;
    title: string;
    formatStandard: string;
    currentVersionId: string | null;
    updatedAt: string;
  };
  project: {
    id: string;
    title: string;
    projectType: string;
    writingLanguage: string;
    scriptFormat: string;
  };
  settings: ScreenplaySettingsResolved;
  scenes: ClientScene[];
  elements: ClientScriptElement[];
  versions: ScreenplayVersionMeta[];
  projectCharacters: Array<{ id: string; name: string }>;
  userShortcuts: EditorShortcuts;
  autosaveIntervalSec: number;
}

function makeClientId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `el_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function normalizeInitialElements(
  els: ClientScriptElement[]
): ClientScriptElement[] {
  if (els.length > 0) return els;
  return [
    {
      id: makeClientId(),
      type: "scene_heading",
      content: "",
      sortOrder: 0,
      sceneId: null,
    },
    {
      id: makeClientId(),
      type: "action",
      content: "",
      sortOrder: 1,
      sceneId: null,
    },
  ];
}

function matchesShortcut(e: KeyboardEvent, pattern: string): boolean {
  const parts = pattern
    .toLowerCase()
    .split("+")
    .map((p) => p.trim());
  const key = parts[parts.length - 1];
  const needsMod = parts.includes("mod") || parts.includes("ctrl") || parts.includes("cmd");
  const needsShift = parts.includes("shift");
  const needsAlt = parts.includes("alt");

  const hasMod = e.ctrlKey || e.metaKey;
  if (needsMod !== hasMod) return false;
  if (needsShift !== e.shiftKey) return false;
  if (needsAlt !== e.altKey) return false;

  return e.key.toLowerCase() === key;
}

const MAX_UNDO_STEPS = 150;

export function ScreenplayEditorWorkspace({
  initialData,
}: {
  initialData: InitialScreenplayWorkspaceData;
}) {
  const { dict, locale, setLocale } = useI18n();
  const { theme, toggleTheme } = useTheme();

  const screenplayId = initialData.screenplay.id;
  const projectId = initialData.project.id;

  const [title, setTitle] = useState(initialData.screenplay.title);
  const [settings, setSettings] = useState<ScreenplaySettingsResolved>(
    initialData.settings
  );
  const [scenes, setScenes] = useState<ClientScene[]>(initialData.scenes);
  const [versions, setVersions] = useState<ScreenplayVersionMeta[]>(
    initialData.versions
  );
  const [shortcuts, setShortcuts] = useState<EditorShortcuts>(
    initialData.userShortcuts
  );

  // Undo/Redo history for elements
  const [elements, setElements] = useState<ClientScriptElement[]>(() =>
    normalizeInitialElements(initialData.elements)
  );
  const undoStackRef = useRef<ClientScriptElement[][]>([]);
  const redoStackRef = useRef<ClientScriptElement[][]>([]);
  const [historyCounters, setHistoryCounters] = useState({
    undo: 0,
    redo: 0,
  });

  // Editor View & Panels
  const [viewMode, setViewMode] = useState<"page" | "continuous">("page");
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [focusMode, setFocusMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Focus & Refs
  const [focusedElementId, setFocusedElementId] = useState<string | null>(
    () => elements[0]?.id ?? null
  );
  const elementRefs = useRef<Map<string, HTMLTextAreaElement>>(new Map());
  const registerRef = useCallback(
    (id: string, node: HTMLTextAreaElement | null) => {
      if (node) {
        elementRefs.current.set(id, node);
      } else {
        elementRefs.current.delete(id);
      }
    },
    []
  );

  const focusBlock = useCallback((id: string, cursorPos?: number) => {
    setFocusedElementId(id);
    requestAnimationFrame(() => {
      const ta = elementRefs.current.get(id);
      if (ta) {
        ta.focus();
        if (typeof cursorPos === "number") {
          const clamped = Math.max(0, Math.min(ta.value.length, cursorPos));
          ta.setSelectionRange(clamped, clamped);
        }
      }
    });
  }, []);

  // Persistence & Offline Recovery & Conflict Detection
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(
    () => new Date(initialData.screenplay.updatedAt)
  );
  const serverUpdatedAtRef = useRef<string>(initialData.screenplay.updatedAt);
  const dirtyRef = useRef(false);
  const editRevisionRef = useRef(0);
  const savingInFlightRef = useRef(false);
  const pendingSaveRef = useRef(false);
  const latestElementsRef = useRef(elements);
  const latestTitleRef = useRef(title);
  latestElementsRef.current = elements;
  latestTitleRef.current = title;
  const lastTextEditRef = useRef<{ elementId: string; timestamp: number } | null>(
    null
  );

  const [recoveryDraft, setRecoveryDraft] =
    useState<LocalScreenplayDraft | null>(null);
  const [conflictInfo, setConflictInfo] = useState<{
    serverUpdatedAt: string;
    serverElementCount: number;
    serverWordCount: number;
  } | null>(null);

  // Modals / Drawers
  const [findOpen, setFindOpen] = useState(false);
  const [findText, setFindText] = useState("");
  const [replaceText, setReplaceText] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);

  const [revisionsOpen, setRevisionsOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareInitialBaseId, setCompareInitialBaseId] = useState<
    string | undefined
  >(undefined);
  const [formatOpen, setFormatOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [deleteSceneTargetId, setDeleteSceneTargetId] = useState<string | null>(
    null
  );

  // Check IndexedDB for newer unsynced local draft on mount
  useEffect(() => {
    let active = true;
    loadLocalScreenplayDraft(screenplayId).then((draft) => {
      if (!active || !draft) return;
      const serverMs = new Date(initialData.screenplay.updatedAt).getTime();
      if (draft.savedLocallyAt > serverMs + 1000) {
        setRecoveryDraft(draft);
      } else {
        clearLocalScreenplayDraft(screenplayId);
      }
    });
    return () => {
      active = false;
    };
  }, [screenplayId, initialData.screenplay.updatedAt]);

  // Helper to commit an undoable edit to elements
  const applyElementsEdit = useCallback(
    (
      updater: (prev: ClientScriptElement[]) => ClientScriptElement[],
      recordHistory = true,
      isContinuousTyping = false
    ) => {
      if (!isContinuousTyping) {
        lastTextEditRef.current = null;
      }
      editRevisionRef.current += 1;
      setElements((prev) => {
        const next = updater(prev).map((el, idx) => ({ ...el, sortOrder: idx }));
        if (recordHistory) {
          undoStackRef.current.push(prev);
          if (undoStackRef.current.length > MAX_UNDO_STEPS) {
            undoStackRef.current.shift();
          }
          redoStackRef.current = [];
          setHistoryCounters({
            undo: undoStackRef.current.length,
            redo: 0,
          });
        }
        dirtyRef.current = true;
        setSaveState("unsaved");
        return next;
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    const prev = undoStackRef.current.pop();
    if (!prev) return;
    lastTextEditRef.current = null;
    editRevisionRef.current += 1;
    setElements((current) => {
      redoStackRef.current.push(current);
      setHistoryCounters({
        undo: undoStackRef.current.length,
        redo: redoStackRef.current.length,
      });
      dirtyRef.current = true;
      setSaveState("unsaved");
      return prev;
    });
  }, []);

  const handleRedo = useCallback(() => {
    const next = redoStackRef.current.pop();
    if (!next) return;
    lastTextEditRef.current = null;
    editRevisionRef.current += 1;
    setElements((current) => {
      undoStackRef.current.push(current);
      setHistoryCounters({
        undo: undoStackRef.current.length,
        redo: redoStackRef.current.length,
      });
      dirtyRef.current = true;
      setSaveState("unsaved");
      return next;
    });
  }, []);

  // Save to Server (concurrency-safe: never drops in-flight edits)
  const persistToServer = useCallback(
    async (opts?: { forceOverwrite?: boolean }): Promise<boolean> => {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setSaveState("offline");
        return false;
      }

      if (savingInFlightRef.current) {
        pendingSaveRef.current = true;
        return false;
      }

      savingInFlightRef.current = true;
      const savingRevision = editRevisionRef.current;
      const snapshotTitle = latestTitleRef.current;
      const snapshotElements = latestElementsRef.current;

      setSaveState("saving");
      let didFollowUp = false;
      try {
        const res = await fetch(`/api/screenplays/${screenplayId}/content`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: snapshotTitle.trim() || initialData.screenplay.title,
            elements: snapshotElements,
            expectedUpdatedAt: serverUpdatedAtRef.current,
            forceOverwrite: opts?.forceOverwrite ?? false,
          }),
        });

        if (res.status === 409) {
          const conflict = await res.json();
          setConflictInfo({
            serverUpdatedAt: conflict.serverUpdatedAt,
            serverElementCount: conflict.serverElementCount,
            serverWordCount: conflict.serverWordCount,
          });
          setSaveState("error");
          return false;
        }

        if (!res.ok) {
          setSaveState("error");
          return false;
        }

        const payload = await res.json();
        serverUpdatedAtRef.current = payload.screenplay.updatedAt;
        setScenes(payload.scenes);

        const idRemap: Record<string, string> = payload.idRemap || {};
        const sceneById = new Map<string, string | null>(
          (payload.elements as ClientScriptElement[]).map((e) => [
            e.id,
            e.sceneId,
          ])
        );
        // Sync assigned sceneIds & any collision-remapped IDs gently without overwriting newer text
        setElements((curr) =>
          curr.map((el) => {
            const mappedId = idRemap[el.id] ?? el.id;
            const nextSceneId = sceneById.has(mappedId)
              ? (sceneById.get(mappedId) ?? el.sceneId)
              : el.sceneId;
            if (mappedId === el.id && nextSceneId === el.sceneId) return el;
            return { ...el, id: mappedId, sceneId: nextSceneId };
          })
        );

        setLastSavedAt(new Date(payload.screenplay.updatedAt));

        if (editRevisionRef.current === savingRevision) {
          dirtyRef.current = false;
          setSaveState("saved");
          await clearLocalScreenplayDraft(screenplayId);
        } else {
          // User continued editing while this save was in flight
          dirtyRef.current = true;
          setSaveState("unsaved");
          didFollowUp = true;
        }
        return true;
      } catch {
        setSaveState(
          typeof navigator !== "undefined" && !navigator.onLine
            ? "offline"
            : "error"
        );
        return false;
      } finally {
        savingInFlightRef.current = false;
        if (pendingSaveRef.current || didFollowUp) {
          pendingSaveRef.current = false;
          setTimeout(() => {
            if (dirtyRef.current) {
              void persistToServer();
            }
          }, 250);
        }
      }
    },
    [screenplayId, initialData.screenplay.title]
  );

  // Write IndexedDB draft & schedule debounced autosave whenever dirty
  useEffect(() => {
    if (!dirtyRef.current) return;

    saveLocalScreenplayDraft({
      screenplayId,
      title,
      elements,
      baseUpdatedAt: serverUpdatedAtRef.current,
      savedLocallyAt: Date.now(),
    });

    const intervalMs = Math.max(2, initialData.autosaveIntervalSec || 5) * 1000;
    const timer = setTimeout(() => {
      persistToServer();
    }, intervalMs);

    return () => clearTimeout(timer);
  }, [
    elements,
    title,
    screenplayId,
    initialData.autosaveIntervalSec,
    persistToServer,
  ]);

  // Retry when back online
  useEffect(() => {
    const onOnline = () => {
      if (dirtyRef.current) persistToServer();
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [persistToServer]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (matchesShortcut(e, shortcuts.save)) {
        e.preventDefault();
        persistToServer();
        return;
      }
      if (matchesShortcut(e, shortcuts.find) || matchesShortcut(e, shortcuts.replace)) {
        e.preventDefault();
        setFindOpen(true);
        return;
      }
      if (matchesShortcut(e, shortcuts.focusMode)) {
        e.preventDefault();
        setFocusMode((v) => !v);
        return;
      }
      const active = document.activeElement as HTMLElement | null;
      const isNonScriptInput =
        active &&
        ((active.tagName === "INPUT" || active.tagName === "SELECT") ||
          (active.tagName === "TEXTAREA" &&
            !active.hasAttribute("data-element-id")));
      if (isNonScriptInput) return;

      if (matchesShortcut(e, shortcuts.redo)) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (matchesShortcut(e, shortcuts.undo)) {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [shortcuts, persistToServer, handleUndo, handleRedo]);

  const sceneNumberBySceneId = useMemo(() => {
    const map: Record<string, string> = {};
    scenes.forEach((sc) => {
      map[sc.id] = sc.sceneNumber;
    });
    return map;
  }, [scenes]);

  // Live scene list combining persisted scenes and any newly typed/added unsaved scenes
  const liveScenes = useMemo<ClientScene[]>(() => {
    const byId = new Map(scenes.map((s) => [s.id, s]));
    const out: ClientScene[] = [];
    const usedIds = new Set<string>();
    let idx = 0;

    for (const el of elements) {
      if (el.type !== "scene_heading") continue;
      idx += 1;
      const existing = el.sceneId && !usedIds.has(el.sceneId) ? byId.get(el.sceneId) : undefined;
      if (existing) {
        usedIds.add(existing.id);
        out.push({
          ...existing,
          heading: el.content.trim() || existing.heading,
          sceneNumber:
            settings.sceneNumberingRule === "auto_numeric"
              ? String(idx)
              : existing.sceneNumber || String(idx),
        });
      } else {
        out.push({
          id: `unsaved:${el.id}`,
          sceneNumber: String(idx),
          heading: el.content.trim(),
          intExt: "",
          location: "",
          timeOfDay: "",
          synopsis: "",
          notes: "",
          actLabel: "",
          sortOrder: idx - 1,
          characters: [],
          characterIds: [],
          beatCount: 0,
          timelineCount: 0,
        });
      }
    }
    return out;
  }, [elements, scenes, settings.sceneNumberingRule]);

  // Pagination & Live Metrics
  const pagination = useMemo(
    () => paginateScreenplay(elements, settings, sceneNumberBySceneId),
    [elements, settings, sceneNumberBySceneId]
  );

  // Character suggestions (from DB characters + character cues in script)
  const characterSuggestions = useMemo(() => {
    const set = new Set<string>();
    initialData.projectCharacters.forEach((c) => set.add(c.name.toUpperCase()));
    elements.forEach((el) => {
      if (el.type === "character" && el.content.trim()) {
        set.add(el.content.trim().toUpperCase());
      }
    });
    return Array.from(set).sort();
  }, [initialData.projectCharacters, elements]);

  // Active Element & Active Scene detection
  const focusedElement = useMemo(
    () => elements.find((e) => e.id === focusedElementId) ?? null,
    [elements, focusedElementId]
  );

  const activeSceneId = useMemo(() => {
    if (!focusedElementId) return scenes[0]?.id ?? null;
    const idx = elements.findIndex((e) => e.id === focusedElementId);
    if (idx === -1) return scenes[0]?.id ?? null;
    for (let i = idx; i >= 0; i -= 1) {
      if (elements[i].type === "scene_heading" && elements[i].sceneId) {
        return elements[i].sceneId;
      }
      if (elements[i].sceneId) return elements[i].sceneId;
    }
    return scenes[0]?.id ?? null;
  }, [elements, focusedElementId, scenes]);

  const activeScene = useMemo(
    () => scenes.find((s) => s.id === activeSceneId) ?? null,
    [scenes, activeSceneId]
  );

  // Block Editing Handlers
  const handleChangeText = useCallback(
    (id: string, nextText: string) => {
      const now = Date.now();
      const prevEdit = lastTextEditRef.current;
      const targetEl = latestElementsRef.current.find((e) => e.id === id);
      const detected = targetEl
        ? detectElementTypeFromText(targetEl.type, nextText)
        : null;
      const shouldCoalesce =
        !detected &&
        prevEdit !== null &&
        prevEdit.elementId === id &&
        now - prevEdit.timestamp < 800;

      lastTextEditRef.current = { elementId: id, timestamp: now };

      applyElementsEdit(
        (prev) =>
          prev.map((el) => {
            if (el.id !== id) return el;
            const autoType = detectElementTypeFromText(el.type, nextText);
            return {
              ...el,
              type: autoType ?? el.type,
              content: nextText,
            };
          }),
        !shouldCoalesce,
        true
      );
    },
    [applyElementsEdit]
  );

  const handleSplitEnter = useCallback(
    (id: string, before: string, after: string) => {
      const currTarget = latestElementsRef.current.find((e) => e.id === id);
      if (
        currTarget &&
        before.trim() === "" &&
        after.trim() === "" &&
        (currTarget.type === "dialogue" ||
          currTarget.type === "parenthetical" ||
          currTarget.type === "character")
      ) {
        applyElementsEdit((prev) =>
          prev.map((el) =>
            el.id === id ? { ...el, type: "action", content: "" } : el
          )
        );
        focusBlock(id, 0);
        return;
      }

      const newId = makeClientId();
      applyElementsEdit((prev) => {
        const idx = prev.findIndex((e) => e.id === id);
        if (idx === -1) return prev;
        const curr = prev[idx];
        const nextType = getNextElementOnEnter(
          curr.type,
          before.trim() === ""
        );
        let finalBefore = before;
        if (
          curr.type === "parenthetical" &&
          finalBefore.trim().startsWith("(") &&
          !finalBefore.trim().endsWith(")")
        ) {
          finalBefore = `${finalBefore.trimEnd()})`;
        }
        const updatedCurr: ClientScriptElement = {
          ...curr,
          content: finalBefore,
        };
        const inserted: ClientScriptElement = {
          id: newId,
          type: nextType,
          content: after,
          sortOrder: idx + 1,
          sceneId: nextType === "scene_heading" ? null : curr.sceneId,
        };
        const copy = [...prev];
        copy.splice(idx, 1, updatedCurr, inserted);
        return copy;
      });
      focusBlock(newId, 0);
    },
    [applyElementsEdit, focusBlock]
  );

  const handleCycleTypeTab = useCallback(
    (id: string, shiftKey: boolean, prevType?: ScriptElementType) => {
      applyElementsEdit((prev) =>
        prev.map((el) => {
          if (el.id !== id) return el;
          const nextType = getNextElementOnTab(
            el.type,
            shiftKey,
            prevType,
            el.content.trim() === ""
          );
          return { ...el, type: nextType };
        })
      );
    },
    [applyElementsEdit]
  );

  const handleChangeType = useCallback(
    (id: string, nextType: ScriptElementType) => {
      applyElementsEdit((prev) =>
        prev.map((el) => (el.id === id ? { ...el, type: nextType } : el))
      );
      focusBlock(id);
    },
    [applyElementsEdit, focusBlock]
  );

  const handleBackspaceAtStart = useCallback(
    (id: string) => {
      let targetFocusId: string | null = null;
      let cursorPos = 0;

      applyElementsEdit((prev) => {
        const idx = prev.findIndex((e) => e.id === id);
        if (idx <= 0) return prev;
        const curr = prev[idx];
        const prevEl = prev[idx - 1];
        targetFocusId = prevEl.id;
        cursorPos = prevEl.content.length;

        const merged: ClientScriptElement = {
          ...prevEl,
          content: prevEl.content + curr.content,
        };
        const copy = [...prev];
        copy.splice(idx - 1, 2, merged);
        return copy;
      });

      if (targetFocusId) {
        focusBlock(targetFocusId, cursorPos);
      }
    },
    [applyElementsEdit, focusBlock]
  );

  const handleArrowNavigate = useCallback(
    (id: string, dir: "up" | "down") => {
      const idx = elements.findIndex((e) => e.id === id);
      if (idx === -1) return;
      const nextIdx = dir === "up" ? idx - 1 : idx + 1;
      if (nextIdx < 0 || nextIdx >= elements.length) return;
      const target = elements[nextIdx];
      focusBlock(target.id, dir === "up" ? target.content.length : 0);
    },
    [elements, focusBlock]
  );

  const handlePasteMultiLine = useCallback(
    (id: string, pastedText: string) => {
      const parsed = parsePastedTextToElements(pastedText);
      if (parsed.length === 0) return;

      let lastId = id;
      applyElementsEdit((prev) => {
        const idx = prev.findIndex((e) => e.id === id);
        if (idx === -1) return prev;
        const curr = prev[idx];
        const blocks: ClientScriptElement[] = parsed.map((p, i) => {
          const bid = i === 0 && !curr.content.trim() ? curr.id : makeClientId();
          lastId = bid;
          return {
            id: bid,
            type: p.type,
            content: p.content,
            sortOrder: idx + i,
            sceneId: curr.sceneId,
          };
        });
        const copy = [...prev];
        if (!curr.content.trim()) {
          copy.splice(idx, 1, ...blocks);
        } else {
          copy.splice(idx + 1, 0, ...blocks);
        }
        return copy;
      });

      focusBlock(lastId);
    },
    [applyElementsEdit, focusBlock]
  );

  // Find & Replace matching
  const searchMatches = useMemo(() => {
    const q = findText.trim();
    if (!q) return [];
    const needle = caseSensitive ? q : q.toLowerCase();
    return elements
      .filter((el) => {
        const hay = caseSensitive ? el.content : el.content.toLowerCase();
        return hay.includes(needle);
      })
      .map((el) => el.id);
  }, [elements, findText, caseSensitive]);

  const searchMatchSet = useMemo(
    () => new Set(searchMatches),
    [searchMatches]
  );
  const activeSearchMatchId =
    searchMatches.length > 0
      ? searchMatches[activeMatchIdx % searchMatches.length]
      : null;

  useEffect(() => {
    if (activeSearchMatchId) {
      elementRefs.current.get(activeSearchMatchId)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [activeSearchMatchId]);

  function handleReplaceOne() {
    if (!activeSearchMatchId || !findText) return;
    const flags = caseSensitive ? "" : "i";
    const escaped = findText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, flags);
    applyElementsEdit((prev) =>
      prev.map((el) =>
        el.id === activeSearchMatchId
          ? { ...el, content: el.content.replace(regex, replaceText) }
          : el
      )
    );
  }

  function handleReplaceAll() {
    if (!findText) return;
    const flags = caseSensitive ? "g" : "gi";
    const escaped = findText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, flags);
    applyElementsEdit((prev) =>
      prev.map((el) => ({
        ...el,
        content: el.content.replace(regex, replaceText),
      }))
    );
  }

  // Scene Management Handlers
  function getUnsavedSceneSlice(headingElementId: string): ClientScriptElement[] {
    const startIdx = elements.findIndex((e) => e.id === headingElementId);
    if (startIdx === -1) return [];
    const slice = [elements[startIdx]];
    for (let i = startIdx + 1; i < elements.length; i += 1) {
      if (elements[i].type === "scene_heading") break;
      slice.push(elements[i]);
    }
    return slice;
  }

  function handleSelectScene(sceneId: string) {
    const headingEl = sceneId.startsWith("unsaved:")
      ? elements.find((e) => e.id === sceneId.slice("unsaved:".length))
      : elements.find(
          (e) => e.sceneId === sceneId && e.type === "scene_heading"
        );
    if (headingEl) {
      focusBlock(headingEl.id);
      elementRefs.current.get(headingEl.id)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }

  function handleAddScene() {
    const headingId = makeClientId();
    const actionId = makeClientId();
    const prefix =
      settings.formatStandard === "vietnamese_custom" &&
      settings.vietnameseConfig.sceneHeadingPrefixStyle === "noi_ngoai_vi"
        ? "NỘI. "
        : "INT. ";

    applyElementsEdit((prev) => [
      ...prev,
      {
        id: headingId,
        type: "scene_heading",
        content: prefix,
        sortOrder: prev.length,
        sceneId: null,
      },
      {
        id: actionId,
        type: "action",
        content: "",
        sortOrder: prev.length + 1,
        sceneId: null,
      },
    ]);
    focusBlock(headingId, prefix.length);
  }

  function handleDuplicateScene(sceneId: string) {
    const sceneEls = sceneId.startsWith("unsaved:")
      ? getUnsavedSceneSlice(sceneId.slice("unsaved:".length))
      : elements.filter((e) => e.sceneId === sceneId);
    if (sceneEls.length === 0) return;
    const cloned = sceneEls.map((e, i) => ({
      ...e,
      id: makeClientId(),
      sceneId: null,
      sortOrder: elements.length + i,
    }));
    applyElementsEdit((prev) => [...prev, ...cloned]);
    if (cloned[0]) focusBlock(cloned[0].id);
  }

  async function handleConfirmDeleteScene() {
    if (!deleteSceneTargetId) return;
    const targetId = deleteSceneTargetId;
    setDeleteSceneTargetId(null);

    if (targetId.startsWith("unsaved:")) {
      const sliceIds = new Set(
        getUnsavedSceneSlice(targetId.slice("unsaved:".length)).map((e) => e.id)
      );
      if (sliceIds.size > 0) {
        applyElementsEdit((prev) => prev.filter((e) => !sliceIds.has(e.id)));
      }
      return;
    }

    if (dirtyRef.current) {
      const ok = await persistToServer();
      if (!ok) return;
    }
    const res = await fetch(
      `/api/screenplays/${screenplayId}/scenes/${targetId}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      const payload = await res.json();
      serverUpdatedAtRef.current = payload.screenplay.updatedAt;
      setScenes(payload.scenes);
      setElements(normalizeInitialElements(payload.elements));
      dirtyRef.current = false;
      setSaveState("saved");
      setLastSavedAt(new Date(payload.screenplay.updatedAt));
    }
  }

  async function handleReorderScenes(orderedSceneIds: string[]) {
    if (dirtyRef.current) {
      const ok = await persistToServer();
      if (!ok) return;
    }
    const cleanIds = orderedSceneIds.filter((sid) => !sid.startsWith("unsaved:"));
    if (cleanIds.length === 0) return;
    const res = await fetch(
      `/api/screenplays/${screenplayId}/scenes/reorder`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderedSceneIds: cleanIds }),
      }
    );
    if (res.ok) {
      const payload = await res.json();
      serverUpdatedAtRef.current = payload.screenplay.updatedAt;
      setScenes(payload.scenes);
      setElements(normalizeInitialElements(payload.elements));
      dirtyRef.current = false;
      setSaveState("saved");
      setLastSavedAt(new Date(payload.screenplay.updatedAt));
    }
  }

  async function handleRenumberScenes() {
    await handleReorderScenes(scenes.map((s) => s.id));
  }

  async function handleSaveSceneMeta(
    sceneId: string,
    payload: {
      sceneNumber: string;
      intExt: string;
      location: string;
      timeOfDay: string;
      actLabel: string;
      synopsis: string;
      notes: string;
      characterIds?: string[];
    }
  ) {
    if (dirtyRef.current) {
      const ok = await persistToServer();
      if (!ok) return;
    }
    const res = await fetch(
      `/api/screenplays/${screenplayId}/scenes/${sceneId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
    if (res.ok) {
      const data = await res.json();
      serverUpdatedAtRef.current = data.screenplay.updatedAt;
      setScenes(data.scenes);
      const updatedHeading = (data.elements as ClientScriptElement[]).find(
        (el) => el.sceneId === sceneId && el.type === "scene_heading"
      );
      if (updatedHeading) {
        setElements((curr) =>
          curr.map((el) =>
            el.id === updatedHeading.id ||
            (el.sceneId === sceneId && el.type === "scene_heading")
              ? { ...el, content: updatedHeading.content }
              : el
          )
        );
      }
      setLastSavedAt(new Date(data.screenplay.updatedAt));
    }
  }

  // Revisions & Versions
  async function handleCreateVersion(payload: {
    label: string;
    notes: string;
    markAsCurrent: boolean;
  }) {
    if (dirtyRef.current) {
      const ok = await persistToServer();
      if (!ok) return;
    }
    const res = await fetch(`/api/screenplays/${screenplayId}/versions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json();
      setVersions(data.versions);
    }
  }

  async function handleRestoreVersion(versionId: string) {
    const res = await fetch(
      `/api/screenplays/${screenplayId}/versions/${versionId}/restore`,
      { method: "POST" }
    );
    if (res.ok) {
      const data = await res.json();
      serverUpdatedAtRef.current = data.screenplay.updatedAt;
      setScenes(data.scenes);
      setElements(normalizeInitialElements(data.elements));
      setVersions(data.versions);
      undoStackRef.current = [];
      redoStackRef.current = [];
      setHistoryCounters({ undo: 0, redo: 0 });
      dirtyRef.current = false;
      setSaveState("saved");
      setLastSavedAt(new Date(data.screenplay.updatedAt));
      setRevisionsOpen(false);
    }
  }

  // Format Settings
  async function handleSaveFormatSettings(next: ScreenplaySettingsResolved) {
    const res = await fetch(`/api/projects/${projectId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scriptFormat: next.formatStandard,
        settings: {
          paperSize: next.paperSize,
          fontFamily: next.fontFamily,
          fontSizePt: next.fontSizePt,
          lineHeight: next.lineHeight,
          margins: next.margins,
          sceneNumberingRule: next.sceneNumberingRule,
          headingStyleRule: next.headingStyleRule,
          minutesPerPageEstimate: next.minutesPerPageEstimate,
          vietnameseFormatConfig: next.vietnameseConfig,
        },
      }),
    });
    if (res.ok) {
      await fetch(`/api/screenplays/${screenplayId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ formatStandard: next.formatStandard }),
      });
      setSettings(next);
    }
  }

  async function handleSaveShortcuts(next: EditorShortcuts) {
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shortcuts: next }),
    });
    if (res.ok) {
      setShortcuts(next);
    }
  }

  function toggleFullscreen() {
    if (typeof document === "undefined") return;
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().then(
        () => setIsFullscreen(true),
        () => {}
      );
    } else {
      document.exitFullscreen?.().then(
        () => setIsFullscreen(false),
        () => {}
      );
    }
  }

  const quickElementButtons: ScriptElementType[] = [
    "scene_heading",
    "action",
    "character",
    "dialogue",
    "parenthetical",
    "transition",
    "shot",
    ...(settings.formatStandard === "vietnamese_custom" ||
    settings.vietnameseConfig.showDirectorNotesElement
      ? (["director_note"] as ScriptElementType[])
      : []),
  ];

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Top Toolbar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3">
        <div className="flex min-w-0 items-center gap-2">
          <Link href={`/projects/${projectId}`}>
            <Button variant="ghost" size="sm" title={dict.editor.backToProject}>
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{initialData.project.title}</span>
            </Button>
          </Link>

          <span className="text-[var(--border-strong)]">/</span>

          <input
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              editRevisionRef.current += 1;
              dirtyRef.current = true;
              setSaveState("unsaved");
            }}
            className="min-w-0 max-w-52 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--border-subtle)] focus:border-[var(--accent-primary)] focus:outline-none"
          />

          <SaveStatusBadge state={saveState} lastSavedAt={lastSavedAt} />
        </div>

        <div className="flex items-center gap-1 overflow-x-auto">
          {!focusMode && (
            <button
              type="button"
              onClick={() => setLeftOpen((v) => !v)}
              title={dict.editor.navigator.title}
              className="hidden md:inline-flex h-8 w-8 items-center justify-center rounded border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] cursor-pointer"
            >
              {leftOpen ? (
                <PanelLeftClose className="h-3.5 w-3.5" />
              ) : (
                <PanelLeftOpen className="h-3.5 w-3.5" />
              )}
            </button>
          )}

          <Button
            size="sm"
            variant="ghost"
            disabled={historyCounters.undo === 0}
            onClick={handleUndo}
            title={dict.editor.undo}
          >
            <Undo2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={historyCounters.redo === 0}
            onClick={handleRedo}
            title={dict.editor.redo}
          >
            <Redo2 className="h-3.5 w-3.5" />
          </Button>

          <Button
            size="sm"
            variant={findOpen ? "secondary" : "ghost"}
            onClick={() => setFindOpen((v) => !v)}
            title={dict.editor.findReplace}
          >
            <Search className="h-3.5 w-3.5" />
          </Button>

          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              setViewMode((v) => (v === "page" ? "continuous" : "page"))
            }
            title={
              viewMode === "page"
                ? dict.editor.continuousView
                : dict.editor.pageView
            }
          >
            {viewMode === "page" ? (
              <FileText className="h-3.5 w-3.5" />
            ) : (
              <ScrollText className="h-3.5 w-3.5" />
            )}
            <span className="hidden xl:inline">
              {viewMode === "page"
                ? dict.editor.pageView
                : dict.editor.continuousView}
            </span>
          </Button>

          <Button
            size="sm"
            variant={focusMode ? "primary" : "ghost"}
            onClick={() => setFocusMode((v) => !v)}
            title={
              focusMode ? dict.editor.exitFocusMode : dict.editor.focusMode
            }
          >
            <Eye className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">
              {focusMode ? dict.editor.exitFocusMode : dict.editor.focusMode}
            </span>
          </Button>

          {!focusMode && (
            <>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setRevisionsOpen(true)}
                title={dict.editor.revisions}
              >
                <History className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">{dict.editor.revisions}</span>
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setCompareInitialBaseId(undefined);
                  setCompareOpen(true);
                }}
                title={dict.editor.compareDrafts}
              >
                <GitCompare className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">
                  {dict.editor.compareDrafts}
                </span>
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setFormatOpen(true)}
                title={dict.editor.formatSettings}
              >
                <Sliders className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setShortcutsOpen(true)}
                title={dict.editor.shortcuts}
              >
                <Keyboard className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setImportOpen(true)}
                title={dict.exportImport.importTitle}
              >
                <Upload className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setExportOpen(true)}
                title={dict.exportImport.exportTitle}
              >
                <Download className="h-3.5 w-3.5" />
              </Button>
            </>
          )}

          <button
            type="button"
            onClick={toggleFullscreen}
            title={
              isFullscreen
                ? dict.editor.exitFullscreen
                : dict.editor.fullscreen
            }
            className="inline-flex h-8 w-8 items-center justify-center rounded border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setLocale(locale === "vi" ? "en" : "vi")}
            title={dict.common.languageLabel}
            className="inline-flex h-8 items-center gap-1 rounded border border-[var(--border-subtle)] px-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] cursor-pointer"
          >
            <Languages className="h-3.5 w-3.5" />
            {locale === "vi" ? "VI" : "EN"}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            title={
              theme === "light" ? dict.common.themeDark : dict.common.themeLight
            }
            className="inline-flex h-8 w-8 items-center justify-center rounded border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] cursor-pointer"
          >
            {theme === "light" ? (
              <Moon className="h-3.5 w-3.5" />
            ) : (
              <Sun className="h-3.5 w-3.5" />
            )}
          </button>

          <Button
            size="sm"
            variant="primary"
            onClick={() => persistToServer()}
            disabled={saveState === "saving"}
          >
            <Save className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{dict.common.save}</span>
          </Button>

          {!focusMode && (
            <button
              type="button"
              onClick={() => setRightOpen((v) => !v)}
              title={dict.editor.inspector.title}
              className="hidden lg:inline-flex h-8 w-8 items-center justify-center rounded border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] cursor-pointer"
            >
              {rightOpen ? (
                <PanelRightClose className="h-3.5 w-3.5" />
              ) : (
                <PanelRightOpen className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </div>
      </header>

      {/* Local IndexedDB Recovery Banner */}
      {recoveryDraft && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--status-warning)]/40 bg-[var(--status-warning-bg)] px-4 py-2 text-xs">
          <span>{dict.editor.recoveryBanner.message}</span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                clearLocalScreenplayDraft(screenplayId);
                setRecoveryDraft(null);
              }}
            >
              {dict.editor.recoveryBanner.discard}
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setTitle(recoveryDraft.title);
                applyElementsEdit(() =>
                  normalizeInitialElements(recoveryDraft.elements)
                );
                setRecoveryDraft(null);
              }}
            >
              {dict.editor.recoveryBanner.restore}
            </Button>
          </div>
        </div>
      )}

      {/* 3-Pane Editor Body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {!focusMode && leftOpen && (
          <aside className="hidden md:flex w-68 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)]">
            <SceneNavigator
              scenes={liveScenes}
              activeSceneId={activeSceneId}
              onSelectScene={handleSelectScene}
              onAddScene={handleAddScene}
              onDuplicateScene={handleDuplicateScene}
              onDeleteScene={(sid) => setDeleteSceneTargetId(sid)}
              onReorderScenes={handleReorderScenes}
              onRenumberScenes={handleRenumberScenes}
            />
          </aside>
        )}

        <main className="relative flex-1 overflow-y-auto bg-[var(--bg-canvas)]">
          <ScreenplayCanvas
            pagination={pagination}
            settings={settings}
            writingLanguage={initialData.project.writingLanguage}
            viewMode={viewMode}
            focusedElementId={focusedElementId}
            searchMatchIds={searchMatchSet}
            activeSearchMatchId={activeSearchMatchId}
            characterSuggestions={characterSuggestions}
            registerRef={registerRef}
            onFocus={setFocusedElementId}
            onChangeText={handleChangeText}
            onSplitEnter={handleSplitEnter}
            onCycleTypeTab={handleCycleTypeTab}
            onChangeType={handleChangeType}
            onBackspaceAtStart={handleBackspaceAtStart}
            onArrowNavigate={handleArrowNavigate}
            onPasteMultiLine={handlePasteMultiLine}
          />
        </main>

        {!focusMode && rightOpen && (
          <aside className="hidden lg:flex w-76 shrink-0 flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <SceneInspector
              scene={activeScene}
              settings={settings}
              projectCharacters={initialData.projectCharacters}
              onSaveSceneMeta={handleSaveSceneMeta}
            />
          </aside>
        )}
      </div>

      {/* Bottom Status Bar */}
      <footer className="flex min-h-10 shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs">
        {/* Element Type Switcher */}
        <div className="flex flex-wrap items-center gap-1">
          {quickElementButtons.map((elType) => {
            const active = focusedElement?.type === elType;
            return (
              <button
                key={elType}
                type="button"
                disabled={!focusedElement}
                onMouseDown={(e) => {
                  e.preventDefault();
                  if (focusedElement) {
                    handleChangeType(focusedElement.id, elType);
                  }
                }}
                className={`rounded px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                    : "bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                {dict.editor.elements[elType]}
              </button>
            );
          })}
        </div>

        {/* Live Counts & Runtime Estimate */}
        <div className="flex items-center gap-3 text-[11px] text-[var(--text-secondary)]">
          <span>
            <strong>{pagination.pageCount}</strong> {dict.editor.statusBar.pages}
          </span>
          <span>
            <strong>{pagination.sceneCount}</strong>{" "}
            {dict.editor.statusBar.scenes}
          </span>
          <span>
            <strong>{pagination.wordCount}</strong> {dict.editor.statusBar.words}
          </span>
          <span
            title={dict.editor.statusBar.runtimeDisclaimer}
            className="cursor-help border-b border-dotted border-[var(--border-strong)]"
          >
            {dict.editor.statusBar.runtimePrefix}
            {pagination.estimatedRuntimeMin} {dict.editor.statusBar.minutesUnit}
          </span>
        </div>
      </footer>

      {/* Floating Find & Replace */}
      <FindReplaceBar
        open={findOpen}
        findText={findText}
        replaceText={replaceText}
        caseSensitive={caseSensitive}
        matchCount={searchMatches.length}
        activeMatchIndex={
          searchMatches.length > 0 ? activeMatchIdx % searchMatches.length : 0
        }
        onFindTextChange={(v) => {
          setFindText(v);
          setActiveMatchIdx(0);
        }}
        onReplaceTextChange={setReplaceText}
        onToggleCaseSensitive={() => setCaseSensitive((v) => !v)}
        onPrev={() =>
          setActiveMatchIdx((i) =>
            searchMatches.length === 0
              ? 0
              : (i - 1 + searchMatches.length) % searchMatches.length
          )
        }
        onNext={() =>
          setActiveMatchIdx((i) =>
            searchMatches.length === 0 ? 0 : (i + 1) % searchMatches.length
          )
        }
        onReplaceOne={handleReplaceOne}
        onReplaceAll={handleReplaceAll}
        onClose={() => setFindOpen(false)}
      />

      {/* Modals & Drawers */}
      <RevisionsModal
        open={revisionsOpen}
        versions={versions}
        onClose={() => setRevisionsOpen(false)}
        onCreateVersion={handleCreateVersion}
        onRestoreVersion={handleRestoreVersion}
        onCompareVersion={(vid) => {
          setRevisionsOpen(false);
          setCompareInitialBaseId(vid);
          setCompareOpen(true);
        }}
      />

      <ScriptCompareModal
        open={compareOpen}
        screenplayId={screenplayId}
        versions={versions}
        initialBaseId={compareInitialBaseId}
        onClose={() => setCompareOpen(false)}
      />

      <FormatSettingsDrawer
        open={formatOpen}
        initialSettings={settings}
        onClose={() => setFormatOpen(false)}
        onSaveSettings={handleSaveFormatSettings}
      />

      <ShortcutsModal
        open={shortcutsOpen}
        shortcuts={shortcuts}
        onClose={() => setShortcutsOpen(false)}
        onSaveShortcuts={handleSaveShortcuts}
      />

      <ConfirmDialog
        open={Boolean(deleteSceneTargetId)}
        title={dict.editor.navigator.deleteScene}
        message={dict.editor.navigator.confirmDeleteScene}
        confirmLabel={dict.common.delete}
        cancelLabel={dict.common.cancel}
        danger
        onConfirm={handleConfirmDeleteScene}
        onCancel={() => setDeleteSceneTargetId(null)}
      />

      {/* Sync Conflict Modal */}
      <Modal
        open={Boolean(conflictInfo)}
        title={dict.editor.conflictModal.title}
        onClose={() => setConflictInfo(null)}
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            {dict.editor.conflictModal.description}
          </p>
          <div className="grid grid-cols-2 gap-3 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-xs">
            <div>
              <div className="font-semibold text-[var(--text-primary)]">
                {dict.editor.conflictModal.localStats}
              </div>
              <div className="mt-1 text-[var(--text-secondary)]">
                {elements.length} blocks · {pagination.wordCount}{" "}
                {dict.editor.statusBar.words}
              </div>
            </div>
            <div>
              <div className="font-semibold text-[var(--text-primary)]">
                {dict.editor.conflictModal.serverStats}
              </div>
              <div className="mt-1 text-[var(--text-secondary)]">
                {conflictInfo?.serverElementCount ?? 0} blocks ·{" "}
                {conflictInfo?.serverWordCount ?? 0}{" "}
                {dict.editor.statusBar.words}
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Button
              variant="primary"
              onClick={async () => {
                setConflictInfo(null);
                await persistToServer({ forceOverwrite: true });
              }}
            >
              {dict.editor.conflictModal.keepLocalForce}
            </Button>
            <Button
              variant="secondary"
              onClick={async () => {
                await handleCreateVersion({
                  label: "Pre-conflict backup",
                  notes: "Saved before resolving sync conflict",
                  markAsCurrent: false,
                });
                setConflictInfo(null);
                await persistToServer({ forceOverwrite: true });
              }}
            >
              {dict.editor.conflictModal.saveSnapshotFirst}
            </Button>
            <Button
              variant="ghost"
              onClick={async () => {
                const res = await fetch(`/api/screenplays/${screenplayId}`);
                if (res.ok) {
                  const data = await res.json();
                  serverUpdatedAtRef.current = data.screenplay.updatedAt;
                  setScenes(data.scenes);
                  setElements(normalizeInitialElements(data.elements));
                  setSaveState("saved");
                  dirtyRef.current = false;
                  await clearLocalScreenplayDraft(screenplayId);
                }
                setConflictInfo(null);
              }}
            >
              {dict.editor.conflictModal.reloadServer}
            </Button>
          </div>
        </div>
      </Modal>

      <ExportModal
        open={exportOpen}
        projectId={projectId}
        screenplayId={screenplayId}
        defaultScope="screenplay"
        onClose={() => setExportOpen(false)}
      />

      <ImportScreenplayModal
        open={importOpen}
        projectId={projectId}
        currentScreenplayId={screenplayId}
        onClose={() => setImportOpen(false)}
        onImported={async (targetId) => {
          if (targetId === screenplayId) {
            const res = await fetch(`/api/screenplays/${screenplayId}`);
            if (res.ok) {
              const data = await res.json();
              serverUpdatedAtRef.current = data.screenplay.updatedAt;
              setScenes(data.scenes);
              setElements(normalizeInitialElements(data.elements));
              setVersions(data.versions);
              setSaveState("saved");
              dirtyRef.current = false;
            }
          } else {
            window.location.href = `/projects/${projectId}/screenplay/${targetId}`;
          }
        }}
      />
    </div>
  );
}
