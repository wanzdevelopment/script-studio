"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from "lucide-react";
import { useI18n } from "@/components/providers/I18nProvider";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/FormFields";
import { STRUCTURE_TYPES, type StructureType } from "@/lib/domain/enums";
import type { StoryStructureSection } from "@/lib/story/templates";

interface StructureItem {
  id: string;
  templateType: string;
  name: string;
  description: string;
  sections: StoryStructureSection[];
}

export function StoryStructurePanel({ projectId }: { projectId: string }) {
  const { dict } = useI18n();
  const [structures, setStructures] = useState<StructureItem[]>([]);
  const [scenes, setScenes] = useState<
    Array<{ id: string; sceneNumber: string; heading: string }>
  >([]);
  const [characters, setCharacters] = useState<
    Array<{ id: string; name: string }>
  >([]);
  const [events, setEvents] = useState<
    Array<{ id: string; title: string; storyDateLabel: string }>
  >([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<StructureItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Create form
  const [newTemplate, setNewTemplate] = useState<StructureType>("three_act");
  const [newName, setNewName] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/structures`);
      if (res.ok) {
        const data = await res.json();
        const list: StructureItem[] = data.structures || [];
        setStructures(list);
        setScenes(data.scenes || []);
        setCharacters(data.characters || []);
        setEvents(data.events || []);
        setSelectedId((prev) =>
          prev && list.some((s) => s.id === prev) ? prev : list[0]?.id ?? null
        );
      }
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    const found = structures.find((s) => s.id === selectedId) ?? null;
    setDraft(found ? structuredClone(found) : null);
  }, [selectedId, structures]);

  async function handleCreateStructure(e: React.FormEvent) {
    e.preventDefault();
    const resolvedName =
      newName.trim() || dict.projects.structures[newTemplate];
    const res = await fetch(`/api/projects/${projectId}/structures`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        templateType: newTemplate,
        name: resolvedName,
      }),
    });
    if (res.ok) {
      const { structure } = await res.json();
      setNewName("");
      await loadAll();
      setSelectedId(structure.id);
    }
  }

  async function handleSaveStructure() {
    if (!draft) return;
    setSaving(true);
    try {
      const res = await fetch(
        `/api/projects/${projectId}/structures/${draft.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: draft.name,
            description: draft.description,
            sections: draft.sections,
          }),
        }
      );
      if (res.ok) {
        await loadAll();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteStructure(id: string) {
    const res = await fetch(`/api/projects/${projectId}/structures/${id}`, {
      method: "DELETE",
    });
    if (res.ok) await loadAll();
  }

  function toggleSectionLink(
    secIdx: number,
    field: "characterIds" | "sceneIds" | "eventIds",
    targetId: string
  ) {
    if (!draft) return;
    const nextSections = draft.sections.map((sec, i) => {
      if (i !== secIdx) return sec;
      const list = sec[field] || [];
      const nextList = list.includes(targetId)
        ? list.filter((x) => x !== targetId)
        : [...list, targetId];
      return { ...sec, [field]: nextList };
    });
    setDraft({ ...draft, sections: nextSections });
  }

  function moveSection(idx: number, delta: -1 | 1) {
    if (!draft) return;
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= draft.sections.length) return;
    const copy = [...draft.sections];
    const [removed] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, removed);
    setDraft({ ...draft, sections: copy });
  }

  if (loading) {
    return (
      <div className="text-sm text-[var(--text-muted)]">{dict.common.loading}</div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Create Structure Bar */}
      <form
        onSubmit={handleCreateStructure}
        className="grid gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:grid-cols-12"
      >
        <div className="sm:col-span-4">
          <Select
            label={dict.story.structure.templateType}
            value={newTemplate}
            onChange={(e) => setNewTemplate(e.target.value as StructureType)}
          >
            {STRUCTURE_TYPES.map((st) => (
              <option key={st} value={st}>
                {dict.projects.structures[st]}
              </option>
            ))}
          </Select>
        </div>
        <div className="sm:col-span-5">
          <Input
            label={dict.story.structure.structureName}
            placeholder={dict.projects.structures[newTemplate]}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
        </div>
        <div className="flex items-end sm:col-span-3">
          <Button type="submit" variant="primary" className="w-full">
            <Plus className="h-3.5 w-3.5" />
            {dict.story.structure.createStructure}
          </Button>
        </div>
      </form>

      {structures.length === 0 ? (
        <div className="rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-muted)]">
          {dict.story.structure.emptyDesc}
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-1.5 lg:col-span-3">
            {structures.map((st) => (
              <div
                key={st.id}
                onClick={() => setSelectedId(st.id)}
                className={`flex items-center justify-between gap-2 rounded-md border p-3 text-xs cursor-pointer ${
                  st.id === selectedId
                    ? "border-[var(--accent-primary)] bg-[var(--accent-soft)]/50 font-semibold"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate text-[var(--text-primary)]">
                    {st.name}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {st.sections.length} parts
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteStructure(st.id);
                  }}
                  className="rounded p-1 text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          {draft && (
            <div className="space-y-4 lg:col-span-9">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <div className="flex-1 min-w-52">
                  <Input
                    label={dict.story.structure.structureName}
                    value={draft.name}
                    onChange={(e) =>
                      setDraft({ ...draft, name: e.target.value })
                    }
                  />
                </div>
                <div className="flex items-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        sections: [
                          ...draft.sections,
                          {
                            key: `part_${Date.now()}`,
                            title: dict.story.structure.addSection,
                            description: "",
                            purpose: "",
                            characterIds: [],
                            eventIds: [],
                            sceneIds: [],
                          },
                        ],
                      })
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {dict.story.structure.addSection}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    disabled={saving}
                    onClick={handleSaveStructure}
                  >
                    <Save className="h-3.5 w-3.5" />
                    {saving ? dict.common.saving : dict.common.save}
                  </Button>
                </div>
              </div>

              <div className="space-y-3">
                {draft.sections.map((sec, idx) => (
                  <div
                    key={sec.key}
                    className="space-y-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={sec.title}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            sections: draft.sections.map((s, i) =>
                              i === idx ? { ...s, title: e.target.value } : s
                            ),
                          })
                        }
                        className="h-8 flex-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-sm font-semibold"
                      />
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveSection(idx, -1)}
                          disabled={idx === 0}
                          className="rounded p-1 hover:bg-[var(--bg-muted)] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveSection(idx, 1)}
                          disabled={idx === draft.sections.length - 1}
                          className="rounded p-1 hover:bg-[var(--bg-muted)] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft({
                              ...draft,
                              sections: draft.sections.filter(
                                (_, i) => i !== idx
                              ),
                            })
                          }
                          className="rounded p-1 text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <Input
                        label={dict.story.structure.sectionPurpose}
                        value={sec.purpose}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            sections: draft.sections.map((s, i) =>
                              i === idx ? { ...s, purpose: e.target.value } : s
                            ),
                          })
                        }
                      />
                      <Textarea
                        label={dict.story.structure.sectionDescription}
                        rows={2}
                        value={sec.description}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            sections: draft.sections.map((s, i) =>
                              i === idx
                                ? { ...s, description: e.target.value }
                                : s
                            ),
                          })
                        }
                      />
                    </div>

                    {/* Links to Characters, Scenes, Events */}
                    <div className="grid gap-3 border-t border-[var(--border-subtle)] pt-3 text-xs sm:grid-cols-3">
                      <div>
                        <div className="mb-1 font-medium text-[var(--text-secondary)]">
                          {dict.story.structure.linkedCharacters}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {characters.map((c) => {
                            const active = sec.characterIds.includes(c.id);
                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() =>
                                  toggleSectionLink(idx, "characterIds", c.id)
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
                      </div>

                      <div>
                        <div className="mb-1 font-medium text-[var(--text-secondary)]">
                          {dict.story.structure.linkedScenes}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {scenes.map((sc) => {
                            const active = sec.sceneIds.includes(sc.id);
                            return (
                              <button
                                key={sc.id}
                                type="button"
                                onClick={() =>
                                  toggleSectionLink(idx, "sceneIds", sc.id)
                                }
                                className={`rounded border px-2 py-0.5 text-[11px] cursor-pointer ${
                                  active
                                    ? "border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]"
                                    : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                                }`}
                              >
                                #{sc.sceneNumber}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <div className="mb-1 font-medium text-[var(--text-secondary)]">
                          {dict.story.structure.linkedEvents}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {events.map((ev) => {
                            const active = sec.eventIds.includes(ev.id);
                            return (
                              <button
                                key={ev.id}
                                type="button"
                                onClick={() =>
                                  toggleSectionLink(idx, "eventIds", ev.id)
                                }
                                className={`rounded border px-2 py-0.5 text-[11px] cursor-pointer ${
                                  active
                                    ? "border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]"
                                    : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                                }`}
                              >
                                {ev.title}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
