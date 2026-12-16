"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { useI18n } from "@/components/providers/I18nProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/FormFields";
import { safeJsonParse } from "@/lib/domain/enums";
import {
  STORY_ELEMENT_CATEGORIES,
  type StoryBibleCustomSection,
} from "@/lib/story/templates";

interface StoryBibleData {
  worldOverview: string;
  spatialSetting: string;
  temporalSetting: string;
  history: string;
  worldRules: string;
  culture: string;
  society: string;
  politics: string;
  scienceTech: string;
  specialLaws: string;
  mainTheme: string;
  subThemes: string;
  message: string;
  ideologicalConflict: string;
  storyRules: string;
  powerLimits: string;
  supernaturalLaws: string;
  specialConditions: string;
  nonNegotiableCanon: string;
  customSectionsJson: string;
}

interface StoryElementItem {
  id: string;
  category: string;
  title: string;
  summary: string;
  content: string;
}

export function StoryBiblePanel({ projectId }: { projectId: string }) {
  const { dict } = useI18n();
  const [subTab, setSubTab] = useState<
    "world" | "themes" | "rules" | "custom"
  >("world");
  const [bible, setBible] = useState<StoryBibleData | null>(null);
  const [customSections, setCustomSections] = useState<
    StoryBibleCustomSection[]
  >([]);
  const [elements, setElements] = useState<StoryElementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Add element form
  const [newElCategory, setNewElCategory] = useState<string>("location");
  const [newElTitle, setNewElTitle] = useState("");
  const [newElSummary, setNewElSummary] = useState("");
  const [newElContent, setNewElContent] = useState("");

  const loadBible = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/story-bible`);
      if (res.ok) {
        const data = await res.json();
        setBible(data.storyBible);
        setCustomSections(
          safeJsonParse<StoryBibleCustomSection[]>(
            data.storyBible?.customSectionsJson,
            []
          )
        );
        setElements(data.elements || []);
      }
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadBible();
  }, [loadBible]);

  async function handleSaveBible(e: React.FormEvent) {
    e.preventDefault();
    if (!bible) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/story-bible`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          worldOverview: bible.worldOverview,
          spatialSetting: bible.spatialSetting,
          temporalSetting: bible.temporalSetting,
          history: bible.history,
          worldRules: bible.worldRules,
          culture: bible.culture,
          society: bible.society,
          politics: bible.politics,
          scienceTech: bible.scienceTech,
          specialLaws: bible.specialLaws,
          mainTheme: bible.mainTheme,
          subThemes: bible.subThemes,
          message: bible.message,
          ideologicalConflict: bible.ideologicalConflict,
          storyRules: bible.storyRules,
          powerLimits: bible.powerLimits,
          supernaturalLaws: bible.supernaturalLaws,
          specialConditions: bible.specialConditions,
          nonNegotiableCanon: bible.nonNegotiableCanon,
          customSections,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setBible(data.storyBible);
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleAddElement(e: React.FormEvent) {
    e.preventDefault();
    if (!newElTitle.trim()) return;
    const res = await fetch(`/api/projects/${projectId}/story-elements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: newElCategory,
        title: newElTitle.trim(),
        summary: newElSummary.trim(),
        content: newElContent.trim(),
      }),
    });
    if (res.ok) {
      setNewElTitle("");
      setNewElSummary("");
      setNewElContent("");
      await loadBible();
    }
  }

  async function handleDeleteElement(elementId: string) {
    const res = await fetch(
      `/api/projects/${projectId}/story-elements/${elementId}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setElements((prev) => prev.filter((el) => el.id !== elementId));
    }
  }

  if (loading || !bible) {
    return (
      <div className="text-sm text-[var(--text-muted)]">{dict.common.loading}</div>
    );
  }

  const updateField = (key: keyof StoryBibleData, value: string) => {
    setBible((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  return (
    <div className="space-y-5">
      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-1 border-b border-[var(--border-subtle)]">
        {(
          [
            ["world", dict.story.bible.worldbuildingTab],
            ["themes", dict.story.bible.themesTab],
            ["rules", dict.story.bible.rulesTab],
            ["custom", `${dict.story.bible.customElementsTab} (${elements.length})`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setSubTab(k)}
            className={`border-b-2 px-3.5 py-2 text-xs font-medium cursor-pointer ${
              subTab === k
                ? "border-[var(--accent-primary)] text-[var(--text-primary)]"
                : "border-transparent text-[var(--text-secondary)]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab !== "custom" ? (
        <form
          onSubmit={handleSaveBible}
          className="space-y-4 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
        >
          {subTab === "world" && (
            <>
              <Textarea
                label={dict.story.bible.worldOverview}
                rows={3}
                value={bible.worldOverview}
                onChange={(e) => updateField("worldOverview", e.target.value)}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Textarea
                  label={dict.story.bible.spatialSetting}
                  rows={3}
                  value={bible.spatialSetting}
                  onChange={(e) => updateField("spatialSetting", e.target.value)}
                />
                <Textarea
                  label={dict.story.bible.temporalSetting}
                  rows={3}
                  value={bible.temporalSetting}
                  onChange={(e) =>
                    updateField("temporalSetting", e.target.value)
                  }
                />
              </div>
              <Textarea
                label={dict.story.bible.history}
                rows={3}
                value={bible.history}
                onChange={(e) => updateField("history", e.target.value)}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Textarea
                  label={dict.story.bible.worldRules}
                  rows={3}
                  value={bible.worldRules}
                  onChange={(e) => updateField("worldRules", e.target.value)}
                />
                <Textarea
                  label={dict.story.bible.specialLaws}
                  rows={3}
                  value={bible.specialLaws}
                  onChange={(e) => updateField("specialLaws", e.target.value)}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Textarea
                  label={dict.story.bible.culture}
                  rows={2}
                  value={bible.culture}
                  onChange={(e) => updateField("culture", e.target.value)}
                />
                <Textarea
                  label={dict.story.bible.society}
                  rows={2}
                  value={bible.society}
                  onChange={(e) => updateField("society", e.target.value)}
                />
                <Textarea
                  label={dict.story.bible.politics}
                  rows={2}
                  value={bible.politics}
                  onChange={(e) => updateField("politics", e.target.value)}
                />
                <Textarea
                  label={dict.story.bible.scienceTech}
                  rows={2}
                  value={bible.scienceTech}
                  onChange={(e) => updateField("scienceTech", e.target.value)}
                />
              </div>
            </>
          )}

          {subTab === "themes" && (
            <>
              <Textarea
                label={dict.story.bible.mainTheme}
                rows={3}
                value={bible.mainTheme}
                onChange={(e) => updateField("mainTheme", e.target.value)}
              />
              <Textarea
                label={dict.story.bible.subThemes}
                rows={3}
                value={bible.subThemes}
                onChange={(e) => updateField("subThemes", e.target.value)}
              />
              <Textarea
                label={dict.story.bible.message}
                rows={3}
                value={bible.message}
                onChange={(e) => updateField("message", e.target.value)}
              />
              <Textarea
                label={dict.story.bible.ideologicalConflict}
                rows={3}
                value={bible.ideologicalConflict}
                onChange={(e) =>
                  updateField("ideologicalConflict", e.target.value)
                }
              />
            </>
          )}

          {subTab === "rules" && (
            <>
              <Textarea
                label={dict.story.bible.storyRules}
                rows={3}
                value={bible.storyRules}
                onChange={(e) => updateField("storyRules", e.target.value)}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Textarea
                  label={dict.story.bible.powerLimits}
                  rows={3}
                  value={bible.powerLimits}
                  onChange={(e) => updateField("powerLimits", e.target.value)}
                />
                <Textarea
                  label={dict.story.bible.supernaturalLaws}
                  rows={3}
                  value={bible.supernaturalLaws}
                  onChange={(e) =>
                    updateField("supernaturalLaws", e.target.value)
                  }
                />
              </div>
              <Textarea
                label={dict.story.bible.specialConditions}
                rows={3}
                value={bible.specialConditions}
                onChange={(e) =>
                  updateField("specialConditions", e.target.value)
                }
              />
              <Textarea
                label={dict.story.bible.nonNegotiableCanon}
                rows={4}
                value={bible.nonNegotiableCanon}
                onChange={(e) =>
                  updateField("nonNegotiableCanon", e.target.value)
                }
              />
            </>
          )}

          <div className="flex justify-end pt-2">
            <Button type="submit" variant="primary" disabled={saving}>
              <Save className="h-3.5 w-3.5" />
              {saving ? dict.common.saving : dict.common.save}
            </Button>
          </div>
        </form>
      ) : (
        <div className="space-y-6">
          {/* Custom Sections inside StoryBible */}
          <form
            onSubmit={handleSaveBible}
            className="space-y-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                {dict.story.bible.customSectionsTitle}
              </h3>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() =>
                  setCustomSections((prev) => [
                    ...prev,
                    { id: `sec_${Date.now()}`, title: "", content: "" },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" />
                {dict.story.bible.addCustomSection}
              </Button>
            </div>

            {customSections.map((sec, idx) => (
              <div
                key={sec.id}
                className="space-y-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={sec.title}
                    placeholder={dict.story.bible.elementTitle}
                    onChange={(e) =>
                      setCustomSections((prev) =>
                        prev.map((s, i) =>
                          i === idx ? { ...s, title: e.target.value } : s
                        )
                      )
                    }
                    className="h-8 flex-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setCustomSections((prev) =>
                        prev.filter((_, i) => i !== idx)
                      )
                    }
                    className="rounded p-1 text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={sec.content}
                  placeholder={dict.story.bible.elementContent}
                  onChange={(e) =>
                    setCustomSections((prev) =>
                      prev.map((s, i) =>
                        i === idx ? { ...s, content: e.target.value } : s
                      )
                    )
                  }
                  className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-xs"
                />
              </div>
            ))}

            {customSections.length > 0 && (
              <div className="flex justify-end">
                <Button type="submit" size="sm" variant="primary" disabled={saving}>
                  <Save className="h-3.5 w-3.5" />
                  {dict.common.save}
                </Button>
              </div>
            )}
          </form>

          {/* Structured StoryElements */}
          <div className="space-y-4 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <h3 className="text-sm font-semibold">
              {dict.story.bible.elementsTitle}
            </h3>

            <form
              onSubmit={handleAddElement}
              className="grid gap-3 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 sm:grid-cols-12"
            >
              <div className="sm:col-span-3">
                <Select
                  label={dict.story.bible.elementCategory}
                  value={newElCategory}
                  onChange={(e) => setNewElCategory(e.target.value)}
                >
                  {STORY_ELEMENT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {dict.story.bible.categories[cat]}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="sm:col-span-4">
                <Input
                  label={dict.story.bible.elementTitle}
                  required
                  value={newElTitle}
                  onChange={(e) => setNewElTitle(e.target.value)}
                />
              </div>
              <div className="sm:col-span-5">
                <Input
                  label={dict.story.bible.elementSummary}
                  value={newElSummary}
                  onChange={(e) => setNewElSummary(e.target.value)}
                />
              </div>
              <div className="sm:col-span-10">
                <Textarea
                  label={dict.story.bible.elementContent}
                  rows={2}
                  value={newElContent}
                  onChange={(e) => setNewElContent(e.target.value)}
                />
              </div>
              <div className="flex items-end sm:col-span-2">
                <Button type="submit" variant="primary" className="w-full">
                  <Plus className="h-3.5 w-3.5" />
                  {dict.common.create}
                </Button>
              </div>
            </form>

            <div className="grid gap-3 sm:grid-cols-2">
              {elements.map((el) => (
                <div
                  key={el.id}
                  className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Badge>
                        {dict.story.bible.categories[
                          el.category as keyof typeof dict.story.bible.categories
                        ] || el.category}
                      </Badge>
                      <div className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">
                        {el.title}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteElement(el.id)}
                      className="rounded p-1 text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {el.summary && (
                    <p className="mt-1 font-medium text-[var(--text-secondary)]">
                      {el.summary}
                    </p>
                  )}
                  {el.content && (
                    <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-[var(--text-secondary)]">
                      {el.content}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
