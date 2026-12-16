"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, GripVertical, Plus, Save, Trash2 } from "lucide-react";
import { useI18n } from "@/components/providers/I18nProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/FormFields";

interface BeatItem {
  id: string;
  title: string;
  description: string;
  storyFunction: string;
  conflict: string;
  emotionalChange: string;
  sceneId: string | null;
  storyStructureId: string | null;
  sectionKey: string;
  characterIds: string[];
  sortOrder: number;
  scene: { id: string; sceneNumber: string; heading: string } | null;
}

export function BeatSheetPanel({ projectId }: { projectId: string }) {
  const { dict } = useI18n();
  const [beats, setBeats] = useState<BeatItem[]>([]);
  const [scenes, setScenes] = useState<
    Array<{ id: string; sceneNumber: string; heading: string }>
  >([]);
  const [characters, setCharacters] = useState<
    Array<{ id: string; name: string }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [draggedId, setDraggedId] = useState<string | null>(null);

  // Create Beat form
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newFunction, setNewFunction] = useState("");
  const [newConflict, setNewConflict] = useState("");
  const [newEmotional, setNewEmotional] = useState("");
  const [newSceneId, setNewSceneId] = useState("");
  const [newCharIds, setNewCharIds] = useState<string[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [bRes, stRes] = await Promise.all([
        fetch(`/api/projects/${projectId}/beats`),
        fetch(`/api/projects/${projectId}/structures`),
      ]);
      if (bRes.ok) {
        const bData = await bRes.json();
        setBeats(bData.beats || []);
      }
      if (stRes.ok) {
        const stData = await stRes.json();
        setScenes(stData.scenes || []);
        setCharacters(stData.characters || []);
      }
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleAddBeat(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const res = await fetch(`/api/projects/${projectId}/beats`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newTitle.trim(),
        description: newDesc.trim(),
        storyFunction: newFunction.trim(),
        conflict: newConflict.trim(),
        emotionalChange: newEmotional.trim(),
        sceneId: newSceneId || null,
        characterIds: newCharIds,
      }),
    });
    if (res.ok) {
      setNewTitle("");
      setNewDesc("");
      setNewFunction("");
      setNewConflict("");
      setNewEmotional("");
      setNewSceneId("");
      setNewCharIds([]);
      await loadAll();
    }
  }

  async function persistReorder(orderedIds: string[]) {
    const res = await fetch(`/api/projects/${projectId}/beats/reorder`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderedBeatIds: orderedIds }),
    });
    if (res.ok) {
      await loadAll();
    }
  }

  function handleDrop(targetId: string) {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      return;
    }
    const fromIdx = beats.findIndex((b) => b.id === draggedId);
    const toIdx = beats.findIndex((b) => b.id === targetId);
    if (fromIdx === -1 || toIdx === -1) {
      setDraggedId(null);
      return;
    }
    const copy = [...beats];
    const [removed] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, removed);
    setBeats(copy);
    setDraggedId(null);
    persistReorder(copy.map((b) => b.id));
  }

  function moveByOffset(idx: number, delta: -1 | 1) {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= beats.length) return;
    const copy = [...beats];
    const [removed] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, removed);
    setBeats(copy);
    persistReorder(copy.map((b) => b.id));
  }

  async function handleSaveBeat(b: BeatItem) {
    await fetch(`/api/projects/${projectId}/beats/${b.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: b.title,
        description: b.description,
        storyFunction: b.storyFunction,
        conflict: b.conflict,
        emotionalChange: b.emotionalChange,
        sceneId: b.sceneId,
        characterIds: b.characterIds,
      }),
    });
    await loadAll();
  }

  async function handleDeleteBeat(id: string) {
    const res = await fetch(`/api/projects/${projectId}/beats/${id}`, {
      method: "DELETE",
    });
    if (res.ok) await loadAll();
  }

  if (loading) {
    return (
      <div className="text-sm text-[var(--text-muted)]">{dict.common.loading}</div>
    );
  }

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleAddBeat}
        className="space-y-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <Input
            label={dict.story.beats.beatTitle}
            required
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
          />
          <Input
            label={dict.story.beats.storyFunction}
            value={newFunction}
            onChange={(e) => setNewFunction(e.target.value)}
          />
          <Select
            label={dict.story.beats.relatedScene}
            value={newSceneId}
            onChange={(e) => setNewSceneId(e.target.value)}
          >
            <option value="">{dict.common.none}</option>
            {scenes.map((sc) => (
              <option key={sc.id} value={sc.id}>
                #{sc.sceneNumber} · {sc.heading}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label={dict.story.beats.conflict}
            value={newConflict}
            onChange={(e) => setNewConflict(e.target.value)}
          />
          <Input
            label={dict.story.beats.emotionalChange}
            value={newEmotional}
            onChange={(e) => setNewEmotional(e.target.value)}
          />
        </div>

        <Textarea
          label={dict.story.beats.description}
          rows={2}
          value={newDesc}
          onChange={(e) => setNewDesc(e.target.value)}
        />

        {characters.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[var(--text-secondary)]">
              {dict.story.beats.involvedCharacters}:
            </span>
            {characters.map((c) => {
              const active = newCharIds.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() =>
                    setNewCharIds((prev) =>
                      active ? prev.filter((x) => x !== c.id) : [...prev, c.id]
                    )
                  }
                  className={`rounded border px-2 py-0.5 text-[11px] cursor-pointer ${
                    active
                      ? "border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]"
                      : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                  }`}
                >
                  {c.name}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-center justify-between">
          <span className="text-xs text-[var(--text-muted)]">
            {dict.story.beats.dragHint}
          </span>
          <Button type="submit" variant="primary" size="sm">
            <Plus className="h-3.5 w-3.5" />
            {dict.story.beats.addBeat}
          </Button>
        </div>
      </form>

      {beats.length === 0 ? (
        <div className="rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-muted)]">
          {dict.story.beats.emptyDesc}
        </div>
      ) : (
        <div className="space-y-3">
          {beats.map((b, idx) => (
            <div
              key={b.id}
              draggable
              onDragStart={() => setDraggedId(b.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDrop(b.id)}
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <GripVertical className="h-4 w-4 shrink-0 text-[var(--text-muted)] cursor-grab" />
                  <Badge>#{idx + 1}</Badge>
                  <input
                    type="text"
                    value={b.title}
                    onChange={(e) =>
                      setBeats((prev) =>
                        prev.map((x) =>
                          x.id === b.id ? { ...x, title: e.target.value } : x
                        )
                      )
                    }
                    className="h-8 flex-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-sm font-semibold"
                  />
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveByOffset(idx, -1)}
                    disabled={idx === 0}
                    className="rounded p-1 hover:bg-[var(--bg-muted)] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveByOffset(idx, 1)}
                    disabled={idx === beats.length - 1}
                    className="rounded p-1 hover:bg-[var(--bg-muted)] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleSaveBeat(b)}
                  >
                    <Save className="h-3.5 w-3.5" />
                    {dict.common.save}
                  </Button>
                  <button
                    type="button"
                    onClick={() => handleDeleteBeat(b.id)}
                    className="rounded p-1 text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <Input
                  label={dict.story.beats.storyFunction}
                  value={b.storyFunction}
                  onChange={(e) =>
                    setBeats((prev) =>
                      prev.map((x) =>
                        x.id === b.id
                          ? { ...x, storyFunction: e.target.value }
                          : x
                      )
                    )
                  }
                />
                <Input
                  label={dict.story.beats.conflict}
                  value={b.conflict}
                  onChange={(e) =>
                    setBeats((prev) =>
                      prev.map((x) =>
                        x.id === b.id ? { ...x, conflict: e.target.value } : x
                      )
                    )
                  }
                />
                <Select
                  label={dict.story.beats.relatedScene}
                  value={b.sceneId || ""}
                  onChange={(e) =>
                    setBeats((prev) =>
                      prev.map((x) =>
                        x.id === b.id
                          ? { ...x, sceneId: e.target.value || null }
                          : x
                      )
                    )
                  }
                >
                  <option value="">{dict.common.none}</option>
                  {scenes.map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      #{sc.sceneNumber} · {sc.heading}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Textarea
                  label={dict.story.beats.description}
                  rows={2}
                  value={b.description}
                  onChange={(e) =>
                    setBeats((prev) =>
                      prev.map((x) =>
                        x.id === b.id ? { ...x, description: e.target.value } : x
                      )
                    )
                  }
                />
                <Textarea
                  label={dict.story.beats.emotionalChange}
                  rows={2}
                  value={b.emotionalChange}
                  onChange={(e) =>
                    setBeats((prev) =>
                      prev.map((x) =>
                        x.id === b.id
                          ? { ...x, emotionalChange: e.target.value }
                          : x
                      )
                    )
                  }
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
