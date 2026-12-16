import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Columns2,
  Download,
  Eye,
  FileText,
  GitCompare,
  History,
  Keyboard,
  Maximize2,
  Minimize2,
  PanelLeft,
  PanelRight,
  Redo2,
  Save,
  Search,
  Settings2,
  Sparkles,
  Undo2,
  Upload,
} from "lucide-react";
import type { ScreenplayWorkspaceDto } from "@shared/contracts/screenplay.contract";
import {
  DEFAULT_SHORTCUTS,
  REVISION_COLORS,
  SCRIPT_ELEMENT_TYPES,
  type EditorShortcuts,
  type RevisionColor,
  type ScriptElementType,
} from "@shared/domain/enums";
import {
  detectElementTypeFromText,
  getNextElementOnEnter,
  getNextElementOnTab,
  paginateScreenplay,
  parsePastedTextToElements,
  REVISION_COLOR_STYLES,
  type ClientScriptElement,
  type ScreenplaySettingsResolved,
} from "@shared/domain/screenplay";
import { desktopApi } from "@renderer/api/client";
import { Badge } from "@renderer/components/ui/Badge";
import { Button } from "@renderer/components/ui/Button";
import { ConfirmDialog, Modal } from "@renderer/components/ui/Modal";
import { SaveStatusBadge, type SaveState } from "@renderer/components/ui/SaveStatusBadge";
import { ExportModal } from "@renderer/components/io/ExportModal";
import { ImportScreenplayModal } from "@renderer/components/io/ImportScreenplayModal";
import { useI18n } from "@renderer/providers/I18nProvider";
import { FindReplaceBar } from "./FindReplaceBar";
import { FormatSettingsDrawer } from "./FormatSettingsDrawer";
import { RevisionsModal } from "./RevisionsModal";
import { SceneInspector } from "./SceneInspector";
import { SceneNavigator } from "./SceneNavigator";
import { ScreenplayCanvas } from "./ScreenplayCanvas";
import { ScriptCompareModal } from "./ScriptCompareModal";
import { ShortcutsModal } from "./ShortcutsModal";

const SHORTCUTS_STORAGE_KEY = "scriptstudio.editor.shortcuts.v1";

function newId(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function isDialogueBlockType(type: ScriptElementType): boolean {
  return type === "character" || type === "parenthetical" || type === "dialogue";
}

function matchesShortcut(e: KeyboardEvent, combo: string): boolean {
  const parts = combo
    .toLowerCase()
    .split("+")
    .map((p) => p.trim())
    .filter(Boolean);
  const wantMod = parts.includes("mod") || parts.includes("cmd") || parts.includes("ctrl");
  const wantShift = parts.includes("shift");
  const wantAlt = parts.includes("alt");
  const key = parts[parts.length - 1];
  const hasMod = e.metaKey || e.ctrlKey;
  return (
    Boolean(wantMod) === hasMod &&
    Boolean(wantShift) === e.shiftKey &&
    Boolean(wantAlt) === e.altKey &&
    e.key.toLowerCase() === key
  );
}

export function ScreenplayEditorWorkspace({
  initialData,
}: {
  initialData: ScreenplayWorkspaceDto;
}) {
  const { dict } = useI18n();
  const navigate = useNavigate();

  const [workspace, setWorkspace] = useState<ScreenplayWorkspaceDto>(initialData);
  const [title, setTitle] = useState(initialData.screenplay.title);
  const [elements, setElements] = useState<ClientScriptElement[]>(
    initialData.elements
  );
  const [settings, setSettings] = useState<ScreenplaySettingsResolved>(
    initialData.settings
  );

  const [focusedId, setFocusedId] = useState<string | null>(
    initialData.elements[0]?.id ?? null
  );
  const [viewMode, setViewMode] = useState<"page" | "continuous">("page");
  const [focusMode, setFocusMode] = useState(false);
  const [showLeftNav, setShowLeftNav] = useState(true);
  const [showInspector, setShowInspector] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(
    new Date(initialData.screenplay.updatedAt)
  );
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Undo / Redo stacks
  const [undoStack, setUndoStack] = useState<ClientScriptElement[][]>([]);
  const [redoStack, setRedoStack] = useState<ClientScriptElement[][]>([]);

  // Revision mode state
  const [revisionMode, setRevisionMode] = useState(false);
  const [activeRevisionColor, setActiveRevisionColor] = useState<RevisionColor>(
    initialData.versions.find((v) => v.isCurrent)?.revisionColor ?? "blue"
  );

  // Find & Replace
  const [findOpen, setFindOpen] = useState(false);
  const [findText, setFindText] = useState("");
  const [replaceText, setReplaceText] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);

  // Modals / Drawers
  const [revisionsOpen, setRevisionsOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareInitialBaseId, setCompareInitialBaseId] = useState<
    string | undefined
  >(undefined);
  const [formatOpen, setFormatOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [deleteSceneTarget, setDeleteSceneTarget] = useState<string | null>(
    null
  );
  const [conflictInfo, setConflictInfo] = useState<{
    serverUpdatedAt: string;
    serverElementCount: number;
    serverWordCount: number;
  } | null>(null);
  const [recoveryPending, setRecoveryPending] = useState(
    initialData.recoverySnapshot
  );

  const [shortcuts, setShortcuts] = useState<EditorShortcuts>(() => {
    try {
      const raw = window.localStorage.getItem(SHORTCUTS_STORAGE_KEY);
      return raw ? { ...DEFAULT_SHORTCUTS, ...JSON.parse(raw) } : DEFAULT_SHORTCUTS;
    } catch {
      return DEFAULT_SHORTCUTS;
    }
  });

  const blockRefs = useRef<Map<string, HTMLTextAreaElement>>(new Map());
  const isDirtyRef = useRef(false);
  const expectedUpdatedAtRef = useRef(initialData.screenplay.updatedAt);

  useEffect(() => {
    setWorkspace(initialData);
    setTitle(initialData.screenplay.title);
    setElements(initialData.elements);
    setSettings(initialData.settings);
    expectedUpdatedAtRef.current = initialData.screenplay.updatedAt;
    setRecoveryPending(initialData.recoverySnapshot);
    setLastSavedAt(new Date(initialData.screenplay.updatedAt));
    setSaveState("saved");
    isDirtyRef.current = false;
  }, [initialData]);

  const registerRef = useCallback(
    (id: string, node: HTMLTextAreaElement | null) => {
      if (node) blockRefs.current.set(id, node);
      else blockRefs.current.delete(id);
    },
    []
  );

  const focusBlock = useCallback((id: string, cursorPos?: number) => {
    setFocusedId(id);
    requestAnimationFrame(() => {
      const ta = blockRefs.current.get(id);
      if (ta) {
        ta.focus();
        if (cursorPos !== undefined) {
          const pos = Math.max(0, Math.min(cursorPos, ta.value.length));
          ta.setSelectionRange(pos, pos);
        }
      }
    });
  }, []);

  const commitElementsChange = useCallback(
    (
      updater:
        | ClientScriptElement[]
        | ((prev: ClientScriptElement[]) => ClientScriptElement[]),
      pushHistory = true
    ) => {
      setElements((prev) => {
        const nextRaw = typeof updater === "function" ? updater(prev) : updater;
        const next = nextRaw.map((el, idx) => ({ ...el, sortOrder: idx }));
        if (pushHistory) {
          setUndoStack((u) => [...u.slice(-99), prev]);
          setRedoStack([]);
        }
        isDirtyRef.current = true;
        setSaveState("unsaved");
        return next;
      });
    },
    []
  );

  const performSave = useCallback(
    async (opts?: { forceOverwrite?: boolean }) => {
      setSaveState("saving");
      setErrorBanner(null);
      try {
        const res = await desktopApi.screenplays.saveContent({
          screenplayId: workspace.screenplay.id,
          title: title.trim() || workspace.screenplay.title,
          elements: elements.map((el) => ({
            id: el.id,
            type: el.type,
            content: el.content,
            sceneId: el.sceneId,
            formattingAttrs: el.formattingAttrs,
            dualDialogueGroupId: el.dualDialogueGroupId ?? null,
            dualDialogueSide: el.dualDialogueSide ?? null,
            revisionColor: el.revisionColor ?? "white",
            revisionMarked: Boolean(el.revisionMarked),
          })),
          expectedUpdatedAt: expectedUpdatedAtRef.current,
          forceOverwrite: Boolean(opts?.forceOverwrite),
        });

        if (res.conflict) {
          setSaveState("error");
          setConflictInfo({
            serverUpdatedAt: res.serverUpdatedAt,
            serverElementCount: res.serverElementCount,
            serverWordCount: res.serverWordCount,
          });
          return;
        }

        const nextWs = res.workspace;
        setWorkspace(nextWs);
        expectedUpdatedAtRef.current = nextWs.screenplay.updatedAt;
        // Preserve live element IDs / order unless an idRemap occurred
        if (res.idRemap && Object.keys(res.idRemap).length > 0) {
          setElements(nextWs.elements);
        } else {
          // Sync sceneIds assigned by DB back into client elements without clobbering focus
          const dbSceneIdByEl = new Map(
            nextWs.elements.map((e) => [e.id, e.sceneId])
          );
          setElements((prev) =>
            prev.map((e) => ({
              ...e,
              sceneId: dbSceneIdByEl.get(e.id) ?? e.sceneId,
            }))
          );
        }
        setRecoveryPending(null);
        isDirtyRef.current = false;
        setLastSavedAt(new Date(nextWs.screenplay.updatedAt));
        setSaveState("saved");
      } catch (err) {
        setSaveState("error");
        setErrorBanner(err instanceof Error ? err.message : String(err));
      }
    },
    [workspace.screenplay.id, workspace.screenplay.title, title, elements]
  );

  // Crash recovery file flush (~1.5s debounce while dirty)
  useEffect(() => {
    if (saveState !== "unsaved") return;
    const timer = setTimeout(() => {
      void desktopApi.screenplays.writeRecovery({
        screenplayId: workspace.screenplay.id,
        title: title.trim() || workspace.screenplay.title,
        baseUpdatedAt: expectedUpdatedAtRef.current,
        elements: elements.map((el) => ({
          id: el.id,
          type: el.type,
          content: el.content,
          sceneId: el.sceneId,
          formattingAttrs: el.formattingAttrs,
          dualDialogueGroupId: el.dualDialogueGroupId ?? null,
          dualDialogueSide: el.dualDialogueSide ?? null,
          revisionColor: el.revisionColor ?? "white",
          revisionMarked: Boolean(el.revisionMarked),
        })),
      });
    }, 1500);
    return () => clearTimeout(timer);
  }, [saveState, elements, title, workspace.screenplay.id, workspace.screenplay.title]);

  // Background SQLite autosave debounce
  useEffect(() => {
    if (saveState !== "unsaved") return;
    const timer = setTimeout(() => {
      if (isDirtyRef.current) {
        void performSave();
      }
    }, 3000);
    return () => clearTimeout(timer);
  }, [saveState, performSave]);

  const handleUndo = useCallback(() => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const previous = u[u.length - 1];
      setElements((curr) => {
        setRedoStack((r) => [...r.slice(-99), curr]);
        return previous;
      });
      isDirtyRef.current = true;
      setSaveState("unsaved");
      return u.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setElements((curr) => {
        setUndoStack((u) => [...u.slice(-99), curr]);
        return next;
      });
      isDirtyRef.current = true;
      setSaveState("unsaved");
      return r.slice(0, -1);
    });
  }, []);

  // Global keyboard shortcuts inside editor
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (matchesShortcut(e, shortcuts.save)) {
        e.preventDefault();
        void performSave();
      } else if (matchesShortcut(e, shortcuts.find)) {
        e.preventDefault();
        setFindOpen(true);
      } else if (matchesShortcut(e, shortcuts.replace)) {
        e.preventDefault();
        setFindOpen(true);
      } else if (matchesShortcut(e, shortcuts.focusMode)) {
        e.preventDefault();
        setFocusMode((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shortcuts, performSave]);

  // Pagination & metrics driven exclusively by shared engine
  const sceneNumberBySceneId = useMemo(() => {
    const m: Record<string, string> = {};
    for (const sc of workspace.scenes) {
      m[sc.id] = sc.sceneNumber;
    }
    return m;
  }, [workspace.scenes]);

  const pagination = useMemo(
    () => paginateScreenplay(elements, settings, sceneNumberBySceneId),
    [elements, settings, sceneNumberBySceneId]
  );

  // Derived active element & active scene
  const focusedElement = useMemo(
    () => elements.find((el) => el.id === focusedId) ?? null,
    [elements, focusedId]
  );

  const activeSceneId = useMemo(() => {
    if (!focusedId) return workspace.scenes[0]?.id ?? null;
    const idx = elements.findIndex((e) => e.id === focusedId);
    if (idx === -1) return workspace.scenes[0]?.id ?? null;
    for (let i = idx; i >= 0; i -= 1) {
      if (elements[i].sceneId) return elements[i].sceneId;
    }
    return workspace.scenes[0]?.id ?? null;
  }, [elements, focusedId, workspace.scenes]);

  const activeScene = useMemo(
    () => workspace.scenes.find((s) => s.id === activeSceneId) ?? null,
    [workspace.scenes, activeSceneId]
  );

  // Character autocomplete suggestions (project chars + spoken cues)
  const characterSuggestions = useMemo(() => {
    const set = new Set<string>(
      workspace.projectCharacters.map((c) => c.name)
    );
    for (const el of elements) {
      if (el.type === "character" && el.content.trim()) {
        set.add(el.content.trim().toUpperCase());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [workspace.projectCharacters, elements]);

  // Search matches
  const matchElementIds = useMemo(() => {
    const q = findText.trim();
    if (!q) return [] as string[];
    const needle = caseSensitive ? q : q.toLowerCase();
    return elements
      .filter((el) => {
        const hay = caseSensitive ? el.content : el.content.toLowerCase();
        return hay.includes(needle);
      })
      .map((el) => el.id);
  }, [elements, findText, caseSensitive]);

  const searchMatchSet = useMemo(
    () => new Set(matchElementIds),
    [matchElementIds]
  );
  const activeSearchMatchId =
    matchElementIds.length > 0
      ? matchElementIds[activeMatchIdx % matchElementIds.length]
      : null;

  useEffect(() => {
    if (activeSearchMatchId) {
      const ta = blockRefs.current.get(activeSearchMatchId);
      ta?.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }, [activeSearchMatchId]);

  // Element editing callbacks
  const handleChangeText = useCallback(
    (id: string, nextText: string) => {
      commitElementsChange((prev) =>
        prev.map((el) => {
          if (el.id !== id) return el;
          const autoType = detectElementTypeFromText(el.type, nextText);
          return {
            ...el,
            type: autoType ?? el.type,
            content: nextText,
            ...(revisionMode
              ? { revisionMarked: true, revisionColor: activeRevisionColor }
              : {}),
          };
        })
      );
    },
    [commitElementsChange, revisionMode, activeRevisionColor]
  );

  const handleChangeType = useCallback(
    (id: string, nextType: ScriptElementType) => {
      commitElementsChange((prev) =>
        prev.map((el) =>
          el.id === id
            ? {
                ...el,
                type: nextType,
                ...(nextType !== "character" &&
                nextType !== "parenthetical" &&
                nextType !== "dialogue"
                  ? { dualDialogueGroupId: null, dualDialogueSide: null }
                  : {}),
                ...(revisionMode
                  ? { revisionMarked: true, revisionColor: activeRevisionColor }
                  : {}),
              }
            : el
        )
      );
      focusBlock(id);
    },
    [commitElementsChange, focusBlock, revisionMode, activeRevisionColor]
  );

  const handleCycleTypeTab = useCallback(
    (id: string, shiftKey: boolean, prevType?: ScriptElementType) => {
      const curr = elements.find((e) => e.id === id);
      if (!curr) return;
      const nextType = getNextElementOnTab(
        curr.type,
        shiftKey,
        prevType,
        curr.content.trim() === ""
      );
      handleChangeType(id, nextType);
    },
    [elements, handleChangeType]
  );

  const handleSplitEnter = useCallback(
    (id: string, before: string, after: string) => {
      const createdId = newId();
      commitElementsChange((prev) => {
        const idx = prev.findIndex((e) => e.id === id);
        if (idx === -1) return prev;
        const curr = prev[idx];
        const nextType = getNextElementOnEnter(curr.type, before.trim() === "");
        const updatedCurr: ClientScriptElement = {
          ...curr,
          content: before,
          ...(revisionMode
            ? { revisionMarked: true, revisionColor: activeRevisionColor }
            : {}),
        };
        const stayInDual =
          curr.dualDialogueGroupId &&
          isDialogueBlockType(nextType) &&
          curr.type !== "dialogue";

        const inserted: ClientScriptElement = {
          id: createdId,
          type: nextType,
          content: after,
          sortOrder: idx + 1,
          sceneId: curr.sceneId,
          dualDialogueGroupId: stayInDual ? curr.dualDialogueGroupId : null,
          dualDialogueSide: stayInDual ? curr.dualDialogueSide : null,
          revisionColor: revisionMode ? activeRevisionColor : "white",
          revisionMarked: revisionMode,
        };
        const next = [...prev];
        next.splice(idx, 1, updatedCurr, inserted);
        return next;
      });
      focusBlock(createdId, 0);
    },
    [commitElementsChange, focusBlock, revisionMode, activeRevisionColor]
  );

  const handleBackspaceAtStart = useCallback(
    (id: string) => {
      const idx = elements.findIndex((e) => e.id === id);
      if (idx <= 0) return;
      const curr = elements[idx];
      const prevEl = elements[idx - 1];
      const targetPos = prevEl.content.length;

      commitElementsChange((prev) => {
        const i = prev.findIndex((e) => e.id === id);
        if (i <= 0) return prev;
        const next = [...prev];
        if (next[i].content === "") {
          next.splice(i, 1);
        } else {
          next[i - 1] = {
            ...next[i - 1],
            content: `${next[i - 1].content}${next[i].content}`,
          };
          next.splice(i, 1);
        }
        return next;
      });
      focusBlock(prevEl.id, targetPos);
    },
    [elements, commitElementsChange, focusBlock]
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
      const drafts = parsePastedTextToElements(pastedText);
      if (drafts.length === 0) return;
      const groupIdBySeq = new Map<number, string>();
      const newEls: ClientScriptElement[] = drafts.map((d) => {
        let groupId: string | null = null;
        if (d.dualDialogueGroup) {
          if (!groupIdBySeq.has(d.dualDialogueGroup)) {
            groupIdBySeq.set(d.dualDialogueGroup, newId());
          }
          groupId = groupIdBySeq.get(d.dualDialogueGroup)!;
        }
        return {
          id: newId(),
          type: d.type,
          content: d.content,
          sortOrder: 0,
          sceneId: null,
          dualDialogueGroupId: groupId,
          dualDialogueSide: d.dualDialogueSide ?? null,
          revisionColor: revisionMode ? activeRevisionColor : "white",
          revisionMarked: revisionMode,
        };
      });

      commitElementsChange((prev) => {
        const idx = prev.findIndex((e) => e.id === id);
        if (idx === -1) return prev;
        const curr = prev[idx];
        const hydrated = newEls.map((n) => ({ ...n, sceneId: curr.sceneId }));
        const next = [...prev];
        if (curr.content.trim() === "") {
          next.splice(idx, 1, ...hydrated);
        } else {
          next.splice(idx + 1, 0, ...hydrated);
        }
        return next;
      });
      focusBlock(newEls[newEls.length - 1].id);
    },
    [commitElementsChange, focusBlock, revisionMode, activeRevisionColor]
  );

  // Dual Dialogue pair/unpair action
  const handleToggleDualDialogue = useCallback(() => {
    if (!focusedId) return;
    const idx = elements.findIndex((e) => e.id === focusedId);
    if (idx === -1) return;
    const curr = elements[idx];

    // If already in a dual dialogue group -> ungroup cleanly
    if (curr.dualDialogueGroupId) {
      const targetGroup = curr.dualDialogueGroupId;
      commitElementsChange((prev) =>
        prev.map((el) =>
          el.dualDialogueGroupId === targetGroup
            ? { ...el, dualDialogueGroupId: null, dualDialogueSide: null }
            : el
        )
      );
      return;
    }

    // Locate the dialogue sub-block enclosing idx
    let curStart = idx;
    let curEnd = idx;
    if (isDialogueBlockType(curr.type)) {
      while (curStart > 0 && isDialogueBlockType(elements[curStart].type)) {
        if (elements[curStart].type === "character") break;
        curStart -= 1;
      }
      if (!isDialogueBlockType(elements[curStart].type)) curStart += 1;
      while (
        curEnd + 1 < elements.length &&
        isDialogueBlockType(elements[curEnd + 1].type) &&
        elements[curEnd + 1].type !== "character"
      ) {
        curEnd += 1;
      }

      // Check immediately preceding dialogue sub-block
      if (curStart > 0 && isDialogueBlockType(elements[curStart - 1].type)) {
        const prevEnd = curStart - 1;
        let prevStart = prevEnd;
        while (prevStart > 0 && isDialogueBlockType(elements[prevStart].type)) {
          if (elements[prevStart].type === "character") break;
          prevStart -= 1;
        }
        if (!isDialogueBlockType(elements[prevStart].type)) prevStart += 1;

        const groupId = newId();
        commitElementsChange((prev) =>
          prev.map((el, i) => {
            if (i >= prevStart && i <= prevEnd) {
              return {
                ...el,
                dualDialogueGroupId: groupId,
                dualDialogueSide: "left",
              };
            }
            if (i >= curStart && i <= curEnd) {
              return {
                ...el,
                dualDialogueGroupId: groupId,
                dualDialogueSide: "right",
              };
            }
            return el;
          })
        );
        return;
      }

      // No preceding dialogue block -> pair current block as LEFT and insert a RIGHT speaker beside it!
      const groupId = newId();
      const rightCharId = newId();
      const rightDlgId = newId();
      commitElementsChange((prev) => {
        const updated = prev.map((el, i) =>
          i >= curStart && i <= curEnd
            ? {
                ...el,
                dualDialogueGroupId: groupId,
                dualDialogueSide: "left" as const,
              }
            : el
        );
        updated.splice(
          curEnd + 1,
          0,
          {
            id: rightCharId,
            type: "character",
            content: "CHARACTER 2",
            sortOrder: curEnd + 1,
            sceneId: curr.sceneId,
            dualDialogueGroupId: groupId,
            dualDialogueSide: "right",
          },
          {
            id: rightDlgId,
            type: "dialogue",
            content: "",
            sortOrder: curEnd + 2,
            sceneId: curr.sceneId,
            dualDialogueGroupId: groupId,
            dualDialogueSide: "right",
          }
        );
        return updated;
      });
      focusBlock(rightCharId);
      return;
    }

    // Current block is action/etc. -> convert to left character+dialogue + right character+dialogue pair
    const groupId = newId();
    const leftDlgId = newId();
    const rightCharId = newId();
    const rightDlgId = newId();
    commitElementsChange((prev) => {
      const next = [...prev];
      next.splice(
        idx,
        1,
        {
          ...curr,
          type: "character",
          content: curr.content.trim() ? curr.content.toUpperCase() : "CHARACTER 1",
          dualDialogueGroupId: groupId,
          dualDialogueSide: "left",
        },
        {
          id: leftDlgId,
          type: "dialogue",
          content: "",
          sortOrder: idx + 1,
          sceneId: curr.sceneId,
          dualDialogueGroupId: groupId,
          dualDialogueSide: "left",
        },
        {
          id: rightCharId,
          type: "character",
          content: "CHARACTER 2",
          sortOrder: idx + 2,
          sceneId: curr.sceneId,
          dualDialogueGroupId: groupId,
          dualDialogueSide: "right",
        },
        {
          id: rightDlgId,
          type: "dialogue",
          content: "",
          sortOrder: idx + 3,
          sceneId: curr.sceneId,
          dualDialogueGroupId: groupId,
          dualDialogueSide: "right",
        }
      );
      return next;
    });
    focusBlock(leftDlgId);
  }, [focusedId, elements, commitElementsChange, focusBlock]);

  // Revision marking actions
  const handleToggleBlockRevisionMark = useCallback(() => {
    if (!focusedId) return;
    commitElementsChange((prev) =>
      prev.map((el) =>
        el.id === focusedId
          ? {
              ...el,
              revisionMarked: !el.revisionMarked,
              revisionColor: !el.revisionMarked
                ? activeRevisionColor
                : el.revisionColor ?? "white",
            }
          : el
      )
    );
  }, [focusedId, activeRevisionColor, commitElementsChange]);

  const handleClearAllRevisionMarks = useCallback(() => {
    commitElementsChange((prev) =>
      prev.map((el) => ({ ...el, revisionMarked: false }))
    );
  }, [commitElementsChange]);

  // Scene navigator actions
  const handleSelectScene = useCallback(
    (sceneId: string) => {
      const target = elements.find(
        (e) => e.sceneId === sceneId && e.type === "scene_heading"
      );
      if (target) {
        focusBlock(target.id);
        blockRefs.current
          .get(target.id)
          ?.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    },
    [elements, focusBlock]
  );

  const handleAddScene = useCallback(() => {
    const isVi = settings.formatStandard === "vietnamese_custom";
    const headingId = newId();
    const actionId = newId();
    const headingText = isVi ? "NỘI. BỐI CẢNH MỚI - NGÀY" : "INT. NEW LOCATION - DAY";
    commitElementsChange((prev) => [
      ...prev,
      {
        id: headingId,
        type: "scene_heading",
        content: headingText,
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
    focusBlock(headingId);
  }, [settings.formatStandard, commitElementsChange, focusBlock]);

  const handleDuplicateScene = useCallback(
    (sceneId: string) => {
      const sceneEls = elements.filter((e) => e.sceneId === sceneId);
      if (sceneEls.length === 0) return;
      const lastIdx = elements.findIndex(
        (e) => e.id === sceneEls[sceneEls.length - 1].id
      );
      const groupRemap = new Map<string, string>();
      const clones: ClientScriptElement[] = sceneEls.map((e, i) => {
        let dg: string | null = null;
        if (e.dualDialogueGroupId) {
          if (!groupRemap.has(e.dualDialogueGroupId)) {
            groupRemap.set(e.dualDialogueGroupId, newId());
          }
          dg = groupRemap.get(e.dualDialogueGroupId)!;
        }
        return {
          ...e,
          id: newId(),
          sceneId: null,
          content: i === 0 ? `${e.content} (COPY)` : e.content,
          dualDialogueGroupId: dg,
        };
      });
      commitElementsChange((prev) => {
        const next = [...prev];
        next.splice(lastIdx + 1, 0, ...clones);
        return next;
      });
      focusBlock(clones[0].id);
    },
    [elements, commitElementsChange, focusBlock]
  );

  const confirmDeleteScene = useCallback(() => {
    if (!deleteSceneTarget) return;
    commitElementsChange((prev) => {
      const remaining = prev.filter((e) => e.sceneId !== deleteSceneTarget);
      if (remaining.length === 0) {
        return [
          {
            id: newId(),
            type: "scene_heading",
            content:
              settings.formatStandard === "vietnamese_custom"
                ? "NỘI. BỐI CẢNH - NGÀY"
                : "INT. LOCATION - DAY",
            sortOrder: 0,
            sceneId: null,
          },
        ];
      }
      return remaining;
    });
    setDeleteSceneTarget(null);
  }, [deleteSceneTarget, commitElementsChange, settings.formatStandard]);

  const handleReorderScenes = useCallback(
    async (orderedIds: string[]) => {
      if (isDirtyRef.current) {
        await performSave();
      }
      const nextWs = await desktopApi.screenplays.reorderScenes({
        screenplayId: workspace.screenplay.id,
        orderedSceneIds: orderedIds,
      });
      setWorkspace(nextWs);
      setElements(nextWs.elements);
      expectedUpdatedAtRef.current = nextWs.screenplay.updatedAt;
      isDirtyRef.current = false;
      setSaveState("saved");
    },
    [performSave, workspace.screenplay.id]
  );

  const handleRenumberScenes = useCallback(async () => {
    if (workspace.scenes.length === 0) return;
    await handleReorderScenes(workspace.scenes.map((s) => s.id));
  }, [workspace.scenes, handleReorderScenes]);

  const handleSaveSceneMeta = useCallback(
    async (
      sceneId: string,
      payload: {
        sceneNumber: string;
        intExt: string;
        location: string;
        timeOfDay: string;
        actLabel: string;
        synopsis: string;
        notes: string;
        characterIds: string[];
      }
    ) => {
      if (isDirtyRef.current) {
        await performSave();
      }
      await desktopApi.characters.syncSceneLinks({
        screenplayId: workspace.screenplay.id,
        sceneId,
        characterIds: payload.characterIds,
      });
      const nextWs = await desktopApi.screenplays.updateScene({
        screenplayId: workspace.screenplay.id,
        sceneId,
        sceneNumber: payload.sceneNumber,
        intExt: payload.intExt,
        location: payload.location,
        timeOfDay: payload.timeOfDay,
        actLabel: payload.actLabel,
        synopsis: payload.synopsis,
        notes: payload.notes,
      });
      setWorkspace(nextWs);
      setElements(nextWs.elements);
      expectedUpdatedAtRef.current = nextWs.screenplay.updatedAt;
    },
    [performSave, workspace.screenplay.id]
  );

  const handleSaveFormatSettings = useCallback(
    async (nextSettings: ScreenplaySettingsResolved) => {
      await desktopApi.projects.update({
        id: workspace.project.id,
        scriptFormat: nextSettings.formatStandard,
        settings: {
          paperSize: nextSettings.paperSize,
          fontFamily: nextSettings.fontFamily,
          fontSizePt: nextSettings.fontSizePt,
          lineHeight: nextSettings.lineHeight,
          margins: nextSettings.margins,
          sceneNumberingRule: nextSettings.sceneNumberingRule,
          headingStyleRule: nextSettings.headingStyleRule,
          minutesPerPageEstimate: nextSettings.minutesPerPageEstimate,
          vietnameseFormatConfig: nextSettings.vietnameseConfig,
        },
      });
      setSettings(nextSettings);
      const refreshed = await desktopApi.screenplays.get(workspace.screenplay.id);
      setWorkspace(refreshed);
      setSettings(refreshed.settings);
    },
    [workspace.project.id, workspace.screenplay.id]
  );

  const handleToggleFullscreen = useCallback(async () => {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen();
      setIsFullscreen(false);
    }
  }, []);

  // Recovery banner handlers
  const handleRestoreRecovery = useCallback(() => {
    if (!recoveryPending) return;
    setElements(recoveryPending.elements);
    setTitle(recoveryPending.title);
    setRecoveryPending(null);
    isDirtyRef.current = true;
    setSaveState("unsaved");
  }, [recoveryPending]);

  const handleDiscardRecovery = useCallback(async () => {
    await desktopApi.screenplays.clearRecovery(workspace.screenplay.id);
    setRecoveryPending(null);
  }, [workspace.screenplay.id]);

  // Replace handlers
  const handleReplaceOne = useCallback(() => {
    if (!activeSearchMatchId || !findText) return;
    const target = elements.find((e) => e.id === activeSearchMatchId);
    if (!target) return;
    const idx = caseSensitive
      ? target.content.indexOf(findText)
      : target.content.toLowerCase().indexOf(findText.toLowerCase());
    if (idx === -1) return;
    const replaced =
      target.content.slice(0, idx) +
      replaceText +
      target.content.slice(idx + findText.length);
    commitElementsChange((prev) =>
      prev.map((e) => (e.id === target.id ? { ...e, content: replaced } : e))
    );
  }, [
    activeSearchMatchId,
    findText,
    replaceText,
    caseSensitive,
    elements,
    commitElementsChange,
  ]);

  const handleReplaceAll = useCallback(() => {
    if (!findText) return;
    const escaped = findText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(escaped, caseSensitive ? "g" : "gi");
    commitElementsChange((prev) =>
      prev.map((el) => ({
        ...el,
        content: el.content.replace(re, replaceText),
      }))
    );
  }, [findText, replaceText, caseSensitive, commitElementsChange]);

  const activeRevStyle = REVISION_COLOR_STYLES[activeRevisionColor];

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Top Toolbar */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Link to={`/projects/${workspace.project.id}`}>
            <Button size="sm" variant="ghost" title={dict.editor.backToProject}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <input
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              isDirtyRef.current = true;
              setSaveState("unsaved");
            }}
            className="h-7 min-w-[140px] max-w-[240px] rounded border border-transparent bg-transparent px-1.5 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--border-subtle)] focus:border-[var(--accent-primary)] focus:bg-[var(--bg-canvas)] focus:outline-none"
          />
          <SaveStatusBadge state={saveState} lastSavedAt={lastSavedAt} />
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void performSave()}
            disabled={saveState === "saving"}
          >
            <Save className="h-3.5 w-3.5" />
            {dict.common.save}
          </Button>
        </div>

        {/* Center Formatting & Writing Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            title={dict.editor.undo}
          >
            <Undo2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            title={dict.editor.redo}
          >
            <Redo2 className="h-3.5 w-3.5" />
          </Button>

          <select
            value={focusedElement?.type ?? "action"}
            disabled={!focusedElement}
            onChange={(e) => {
              if (focusedElement) {
                handleChangeType(
                  focusedElement.id,
                  e.target.value as ScriptElementType
                );
              }
            }}
            className="h-8 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-xs font-medium text-[var(--text-primary)] focus:outline-none"
          >
            {SCRIPT_ELEMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {dict.editor.elements[t as keyof typeof dict.editor.elements] ?? t}
              </option>
            ))}
          </select>

          <Button
            size="sm"
            variant={focusedElement?.dualDialogueGroupId ? "primary" : "secondary"}
            onClick={handleToggleDualDialogue}
            title={dict.editor.dualDialogue.hint}
          >
            <Columns2 className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">
              {focusedElement?.dualDialogueGroupId
                ? dict.editor.dualDialogue.ungroup
                : dict.editor.dualDialogue.toggle}
            </span>
          </Button>

          <div className="flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5">
            <button
              type="button"
              onClick={() => setRevisionMode((v) => !v)}
              title={dict.editor.revision.modeLabel}
              className={`cursor-pointer rounded px-2 py-1 text-[11px] font-medium ${
                revisionMode
                  ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
              }`}
            >
              <Sparkles className="mr-1 inline h-3 w-3" />
              *
            </button>
            <select
              value={activeRevisionColor}
              onChange={(e) =>
                setActiveRevisionColor(e.target.value as RevisionColor)
              }
              title={dict.editor.revision.revisionColor}
              className="h-6 rounded bg-transparent text-[11px] font-medium focus:outline-none"
              style={{ color: activeRevStyle.badgeTextHex }}
            >
              {REVISION_COLORS.map((c) => (
                <option key={c} value={c}>
                  {dict.editor.revision.colors[c]}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleToggleBlockRevisionMark}
              disabled={!focusedElement}
              title={dict.editor.revision.markChanged}
              className="cursor-pointer rounded px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] disabled:opacity-40"
            >
              ±*
            </button>
            <button
              type="button"
              onClick={handleClearAllRevisionMarks}
              title={dict.editor.revision.clearMarks}
              className="cursor-pointer rounded px-1.5 py-0.5 text-[11px] text-[var(--text-muted)] hover:bg-[var(--bg-muted)]"
            >
              ×*
            </button>
          </div>
        </div>

        {/* Right Workspace Controls */}
        <div className="flex flex-wrap items-center gap-1">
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
            <FileText className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">
              {viewMode === "page"
                ? dict.editor.pageView
                : dict.editor.continuousView}
            </span>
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
            onClick={() => setRevisionsOpen(true)}
            title={dict.editor.revisions}
          >
            <History className="h-3.5 w-3.5" />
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
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setFormatOpen(true)}
            title={dict.editor.formatSettings}
          >
            <Settings2 className="h-3.5 w-3.5" />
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
          <Button
            size="sm"
            variant={focusMode ? "secondary" : "ghost"}
            onClick={() => setFocusMode((v) => !v)}
            title={
              focusMode ? dict.editor.exitFocusMode : dict.editor.focusMode
            }
          >
            <Eye className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void handleToggleFullscreen()}
            title={
              isFullscreen ? dict.editor.exitFullscreen : dict.editor.fullscreen
            }
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </Button>
          {!focusMode && (
            <>
              <Button
                size="sm"
                variant={showLeftNav ? "secondary" : "ghost"}
                onClick={() => setShowLeftNav((v) => !v)}
                title={dict.editor.navigator.title}
              >
                <PanelLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                variant={showInspector ? "secondary" : "ghost"}
                onClick={() => setShowInspector((v) => !v)}
                title={dict.editor.inspector.title}
              >
                <PanelRight className="h-3.5 w-3.5" />
              </Button>
            </>
          )}
        </div>
      </header>

      {/* Banners */}
      {recoveryPending && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--status-warning)] bg-[var(--status-warning-bg)] px-4 py-2 text-xs text-[var(--status-warning)]">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{dict.editor.recoveryBanner.message}</span>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="primary" onClick={handleRestoreRecovery}>
              {dict.editor.recoveryBanner.restore}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void handleDiscardRecovery()}
            >
              {dict.editor.recoveryBanner.discard}
            </Button>
          </div>
        </div>
      )}

      {errorBanner && (
        <div className="shrink-0 border-b border-[var(--status-danger)] bg-[var(--status-danger-bg)] px-4 py-1.5 text-xs text-[var(--status-danger)]">
          {errorBanner}
        </div>
      )}

      {/* Main 3-column Editor Body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {!focusMode && showLeftNav && (
          <aside className="w-64 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)]">
            <SceneNavigator
              scenes={workspace.scenes}
              activeSceneId={activeSceneId}
              onSelectScene={handleSelectScene}
              onAddScene={handleAddScene}
              onDuplicateScene={handleDuplicateScene}
              onDeleteScene={(sid) => setDeleteSceneTarget(sid)}
              onReorderScenes={(ids) => void handleReorderScenes(ids)}
              onRenumberScenes={() => void handleRenumberScenes()}
            />
          </aside>
        )}

        <main className="flex-1 overflow-y-auto bg-[var(--bg-canvas)]">
          <ScreenplayCanvas
            pagination={pagination}
            settings={settings}
            writingLanguage={workspace.project.writingLanguage}
            viewMode={viewMode}
            focusedElementId={focusedId}
            searchMatchIds={searchMatchSet}
            activeSearchMatchId={activeSearchMatchId}
            characterSuggestions={characterSuggestions}
            registerRef={registerRef}
            onFocus={focusBlock}
            onChangeText={handleChangeText}
            onSplitEnter={handleSplitEnter}
            onCycleTypeTab={handleCycleTypeTab}
            onChangeType={handleChangeType}
            onBackspaceAtStart={handleBackspaceAtStart}
            onArrowNavigate={handleArrowNavigate}
            onPasteMultiLine={handlePasteMultiLine}
          />
        </main>

        {!focusMode && showInspector && (
          <aside className="w-72 shrink-0 border-l border-[var(--border-subtle)] bg-[var(--bg-sidebar)]">
            <SceneInspector
              scene={activeScene}
              settings={settings}
              projectCharacters={workspace.projectCharacters}
              onSaveSceneMeta={handleSaveSceneMeta}
            />
          </aside>
        )}
      </div>

      {/* Bottom Status Bar */}
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-1.5 text-xs text-[var(--text-secondary)]">
        <div className="flex flex-wrap items-center gap-3">
          <span>
            <strong className="text-[var(--text-primary)]">
              {pagination.pageCount}
            </strong>{" "}
            {dict.editor.statusBar.pages}
          </span>
          <span>
            <strong className="text-[var(--text-primary)]">
              {pagination.wordCount}
            </strong>{" "}
            {dict.editor.statusBar.words}
          </span>
          <span>
            <strong className="text-[var(--text-primary)]">
              {pagination.sceneCount}
            </strong>{" "}
            {dict.editor.statusBar.scenes}
          </span>
          <span title={dict.editor.statusBar.runtimeDisclaimer}>
            {dict.editor.statusBar.runtimePrefix}{" "}
            <strong className="text-[var(--text-primary)]">
              {pagination.estimatedRuntimeMin}
            </strong>{" "}
            {dict.editor.statusBar.minutesUnit}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {focusedElement && (
            <Badge tone="neutral">
              {dict.editor.elements[
                focusedElement.type as keyof typeof dict.editor.elements
              ] ?? focusedElement.type}
            </Badge>
          )}
          <span
            className="rounded px-1.5 py-0.5 text-[11px] font-medium"
            style={{
              backgroundColor: activeRevStyle.badgeBgHex,
              color: activeRevStyle.badgeTextHex,
            }}
          >
            {dict.editor.revision.colors[activeRevisionColor]}
          </span>
        </div>
      </footer>

      {/* Floating & Modal Tools */}
      <FindReplaceBar
        open={findOpen}
        findText={findText}
        replaceText={replaceText}
        caseSensitive={caseSensitive}
        matchCount={matchElementIds.length}
        activeMatchIndex={activeMatchIdx}
        onFindTextChange={(v) => {
          setFindText(v);
          setActiveMatchIdx(0);
        }}
        onReplaceTextChange={setReplaceText}
        onToggleCaseSensitive={() => setCaseSensitive((v) => !v)}
        onPrev={() =>
          setActiveMatchIdx((i) =>
            matchElementIds.length > 0
              ? (i - 1 + matchElementIds.length) % matchElementIds.length
              : 0
          )
        }
        onNext={() =>
          setActiveMatchIdx((i) =>
            matchElementIds.length > 0 ? (i + 1) % matchElementIds.length : 0
          )
        }
        onReplaceOne={handleReplaceOne}
        onReplaceAll={handleReplaceAll}
        onClose={() => setFindOpen(false)}
      />

      <RevisionsModal
        open={revisionsOpen}
        versions={workspace.versions}
        activeRevisionColor={activeRevisionColor}
        onClose={() => setRevisionsOpen(false)}
        onCreateVersion={async (payload) => {
          if (isDirtyRef.current) {
            await performSave();
          }
          const updatedVersions = await desktopApi.screenplays.createVersion({
            screenplayId: workspace.screenplay.id,
            ...payload,
          });
          setWorkspace((prev) => ({ ...prev, versions: updatedVersions }));
        }}
        onRestoreVersion={async (versionId) => {
          const nextWs = await desktopApi.screenplays.restoreVersion({
            screenplayId: workspace.screenplay.id,
            versionId,
          });
          setWorkspace(nextWs);
          setElements(nextWs.elements);
          expectedUpdatedAtRef.current = nextWs.screenplay.updatedAt;
          isDirtyRef.current = false;
          setSaveState("saved");
          setRevisionsOpen(false);
        }}
        onCompareVersion={(versionId) => {
          setRevisionsOpen(false);
          setCompareInitialBaseId(versionId);
          setCompareOpen(true);
        }}
      />

      <ScriptCompareModal
        open={compareOpen}
        screenplayId={workspace.screenplay.id}
        versions={workspace.versions}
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
        onSaveShortcuts={async (next) => {
          setShortcuts(next);
          window.localStorage.setItem(
            SHORTCUTS_STORAGE_KEY,
            JSON.stringify(next)
          );
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteSceneTarget)}
        title={dict.editor.navigator.deleteScene}
        message={dict.editor.navigator.confirmDeleteScene}
        confirmLabel={dict.common.delete}
        cancelLabel={dict.common.cancel}
        danger
        onConfirm={confirmDeleteScene}
        onCancel={() => setDeleteSceneTarget(null)}
      />

      <ExportModal
        open={exportOpen}
        projectId={workspace.project.id}
        screenplayId={workspace.screenplay.id}
        defaultScope="screenplay"
        onClose={() => setExportOpen(false)}
      />

      <ImportScreenplayModal
        open={importOpen}
        projectId={workspace.project.id}
        currentScreenplayId={workspace.screenplay.id}
        onClose={() => setImportOpen(false)}
        onImported={async (importedId) => {
          if (importedId === workspace.screenplay.id) {
            const refreshed = await desktopApi.screenplays.get(importedId);
            setWorkspace(refreshed);
            setTitle(refreshed.screenplay.title);
            setElements(refreshed.elements);
            expectedUpdatedAtRef.current = refreshed.screenplay.updatedAt;
            isDirtyRef.current = false;
            setSaveState("saved");
          } else {
            navigate(`/projects/${workspace.project.id}/screenplay/${importedId}`);
          }
        }}
      />

      <Modal
        open={Boolean(conflictInfo)}
        title={dict.editor.conflictModal.title}
        onClose={() => setConflictInfo(null)}
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <p className="text-sm text-[var(--text-secondary)]">
            {dict.editor.conflictModal.description}
          </p>
          {conflictInfo && (
            <div className="grid grid-cols-2 gap-3 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-xs">
              <div>
                <div className="font-semibold">
                  {dict.editor.conflictModal.localStats}
                </div>
                <div className="text-[var(--text-muted)]">
                  {elements.length} blocks · {pagination.wordCount} words
                </div>
              </div>
              <div>
                <div className="font-semibold">
                  {dict.editor.conflictModal.serverStats}
                </div>
                <div className="text-[var(--text-muted)]">
                  {conflictInfo.serverElementCount} blocks ·{" "}
                  {conflictInfo.serverWordCount} words
                </div>
              </div>
            </div>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                setConflictInfo(null);
                const latest = await desktopApi.screenplays.get(
                  workspace.screenplay.id
                );
                setWorkspace(latest);
                setTitle(latest.screenplay.title);
                setElements(latest.elements);
                expectedUpdatedAtRef.current = latest.screenplay.updatedAt;
                isDirtyRef.current = false;
                setSaveState("saved");
              }}
            >
              {dict.editor.conflictModal.reloadServer}
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={async () => {
                setConflictInfo(null);
                await performSave({ forceOverwrite: true });
              }}
            >
              {dict.editor.conflictModal.keepLocalForce}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
