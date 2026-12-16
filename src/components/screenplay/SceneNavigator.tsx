"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  GripVertical,
  Hash,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useI18n } from "@/components/providers/I18nProvider";
import { Button } from "@/components/ui/Button";
import type { ClientScene } from "@/lib/screenplay/types";

export function SceneNavigator({
  scenes,
  activeSceneId,
  onSelectScene,
  onAddScene,
  onDuplicateScene,
  onDeleteScene,
  onReorderScenes,
  onRenumberScenes,
}: {
  scenes: ClientScene[];
  activeSceneId: string | null;
  onSelectScene: (sceneId: string) => void;
  onAddScene: () => void;
  onDuplicateScene: (sceneId: string) => void;
  onDeleteScene: (sceneId: string) => void;
  onReorderScenes: (orderedIds: string[]) => void;
  onRenumberScenes: () => void;
}) {
  const { dict } = useI18n();
  const [query, setQuery] = useState("");
  const [charFilter, setCharFilter] = useState("all");
  const [locFilter, setLocFilter] = useState("all");
  const [actFilter, setActFilter] = useState("all");
  const [draggedId, setDraggedId] = useState<string | null>(null);

  const uniqueChars = useMemo(() => {
    const s = new Set<string>();
    scenes.forEach((sc) => sc.characters.forEach((c) => s.add(c)));
    return Array.from(s).sort();
  }, [scenes]);

  const uniqueLocs = useMemo(() => {
    const s = new Set<string>();
    scenes.forEach((sc) => {
      if (sc.location.trim()) s.add(sc.location.trim());
    });
    return Array.from(s).sort();
  }, [scenes]);

  const uniqueActs = useMemo(() => {
    const s = new Set<string>();
    scenes.forEach((sc) => {
      if (sc.actLabel.trim()) s.add(sc.actLabel.trim());
    });
    return Array.from(s).sort();
  }, [scenes]);

  const filteredScenes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scenes.filter((sc) => {
      if (charFilter !== "all" && !sc.characters.includes(charFilter)) {
        return false;
      }
      if (locFilter !== "all" && sc.location.trim() !== locFilter) {
        return false;
      }
      if (actFilter !== "all" && sc.actLabel.trim() !== actFilter) {
        return false;
      }
      if (!q) return true;
      return (
        sc.heading.toLowerCase().includes(q) ||
        sc.location.toLowerCase().includes(q) ||
        sc.synopsis.toLowerCase().includes(q) ||
        sc.sceneNumber.toLowerCase().includes(q)
      );
    });
  }, [scenes, query, charFilter, locFilter, actFilter]);

  const isFiltered =
    query.trim() !== "" ||
    charFilter !== "all" ||
    locFilter !== "all" ||
    actFilter !== "all";

  function moveByOffset(sceneId: string, delta: -1 | 1) {
    const idx = scenes.findIndex((s) => s.id === sceneId);
    if (idx === -1) return;
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= scenes.length) return;
    const ids = scenes.map((s) => s.id);
    const [removed] = ids.splice(idx, 1);
    ids.splice(nextIdx, 0, removed);
    onReorderScenes(ids);
  }

  function handleDrop(targetId: string) {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      return;
    }
    const fromIdx = scenes.findIndex((s) => s.id === draggedId);
    const toIdx = scenes.findIndex((s) => s.id === targetId);
    if (fromIdx === -1 || toIdx === -1) {
      setDraggedId(null);
      return;
    }
    const ids = scenes.map((s) => s.id);
    const [removed] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, removed);
    setDraggedId(null);
    onReorderScenes(ids);
  }

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-2.5">
        <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          {dict.editor.navigator.title} ({scenes.length})
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onRenumberScenes}
            title={dict.editor.navigator.renumberScenes}
            className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Hash className="h-3.5 w-3.5" />
          </button>
          <Button size="sm" variant="secondary" onClick={onAddScene}>
            <Plus className="h-3.5 w-3.5" />
            {dict.editor.navigator.addScene}
          </Button>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="space-y-2 border-b border-[var(--border-subtle)] p-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={dict.editor.navigator.searchScenes}
            className="h-7.5 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-7.5 pr-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        {(uniqueChars.length > 0 ||
          uniqueLocs.length > 0 ||
          uniqueActs.length > 0) && (
          <div className="grid grid-cols-1 gap-1.5">
            {uniqueChars.length > 0 && (
              <select
                value={charFilter}
                onChange={(e) => setCharFilter(e.target.value)}
                aria-label={dict.editor.navigator.filterCharacter}
                className="h-7 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-[11px] text-[var(--text-secondary)] focus:outline-none"
              >
                <option value="all">
                  {dict.editor.navigator.filterCharacter}: {dict.common.all}
                </option>
                {uniqueChars.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            )}
            {uniqueLocs.length > 0 && (
              <select
                value={locFilter}
                onChange={(e) => setLocFilter(e.target.value)}
                aria-label={dict.editor.navigator.filterLocation}
                className="h-7 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-[11px] text-[var(--text-secondary)] focus:outline-none"
              >
                <option value="all">
                  {dict.editor.navigator.filterLocation}: {dict.common.all}
                </option>
                {uniqueLocs.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            )}
            {uniqueActs.length > 0 && (
              <select
                value={actFilter}
                onChange={(e) => setActFilter(e.target.value)}
                aria-label={dict.editor.navigator.filterAct}
                className="h-7 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-[11px] text-[var(--text-secondary)] focus:outline-none"
              >
                <option value="all">
                  {dict.editor.navigator.filterAct}: {dict.common.all}
                </option>
                {uniqueActs.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>

      {/* Scene List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {filteredScenes.length === 0 ? (
          <p className="p-3 text-center text-xs leading-relaxed text-[var(--text-muted)]">
            {dict.editor.navigator.noScenes}
          </p>
        ) : (
          filteredScenes.map((sc, idx) => {
            const active = sc.id === activeSceneId;
            return (
              <div
                key={sc.id}
                draggable={!isFiltered}
                onDragStart={() => setDraggedId(sc.id)}
                onDragOver={(e) => {
                  if (!isFiltered) e.preventDefault();
                }}
                onDrop={() => {
                  if (!isFiltered) handleDrop(sc.id);
                }}
                onClick={() => onSelectScene(sc.id)}
                className={`group rounded-md border p-2.5 text-xs transition-colors cursor-pointer ${
                  active
                    ? "border-[var(--accent-primary)] bg-[var(--accent-soft)]/50"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <div className="flex min-w-0 items-start gap-1.5">
                    {!isFiltered && (
                      <GripVertical className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] opacity-60 group-hover:opacity-100" />
                    )}
                    <span className="shrink-0 rounded bg-[var(--bg-muted)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-primary)]">
                      {sc.sceneNumber || idx + 1}
                    </span>
                    <span className="line-clamp-2 font-medium text-[var(--text-primary)]">
                      {sc.heading || dict.editor.navigator.untitledScene}
                    </span>
                  </div>
                </div>

                {(sc.actLabel || sc.characters.length > 0) && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
                    {sc.actLabel && (
                      <span className="rounded border border-[var(--border-subtle)] px-1 py-0.2">
                        {sc.actLabel}
                      </span>
                    )}
                    {sc.characters.length > 0 && (
                      <span className="truncate">
                        {sc.characters.slice(0, 3).join(", ")}
                        {sc.characters.length > 3 ? ` +${sc.characters.length - 3}` : ""}
                      </span>
                    )}
                  </div>
                )}

                <div
                  className="mt-2 flex items-center justify-end gap-1 opacity-75 group-hover:opacity-100"
                  onClick={(e) => e.stopPropagation()}
                >
                  {!isFiltered && (
                    <>
                      <button
                        type="button"
                        onClick={() => moveByOffset(sc.id, -1)}
                        disabled={idx === 0}
                        title={dict.editor.navigator.moveUp}
                        className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveByOffset(sc.id, 1)}
                        disabled={idx === scenes.length - 1}
                        title={dict.editor.navigator.moveDown}
                        className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => onDuplicateScene(sc.id)}
                    title={dict.editor.navigator.duplicateScene}
                    className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] cursor-pointer"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteScene(sc.id)}
                    title={dict.editor.navigator.deleteScene}
                    className="rounded p-1 text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)] cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
