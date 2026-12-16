import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  History,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import type {
  StoryBeatDto,
  StoryHubOverviewDto,
} from "@shared/contracts/story.contract";
import { STRUCTURE_TYPES, type StructureType } from "@shared/domain/enums";
import {
  STORY_ARC_STATUSES,
  STORY_ARC_TYPES,
  STORY_ELEMENT_CATEGORIES,
  type StoryArcStatus,
  type StoryArcType,
  type StoryElementCategory,
  type SynopsisSlot,
} from "@shared/domain/story-templates";
import { formatDateTime } from "@shared/utils/format";
import { desktopApi } from "@renderer/api/client";
import { AppShell } from "@renderer/components/layout/AppShell";
import { CharactersPanel } from "@renderer/components/story/CharactersPanel";
import { ContinuityPanel } from "@renderer/components/story/ContinuityPanel";
import { Badge } from "@renderer/components/ui/Badge";
import { Button } from "@renderer/components/ui/Button";
import {
  FieldLabel,
  SelectInput,
  TextArea,
  TextInput,
} from "@renderer/components/ui/FormFields";
import { useI18n } from "@renderer/providers/I18nProvider";

type StoryTab =
  | "synopsis"
  | "bible"
  | "characters"
  | "continuity"
  | "arcs"
  | "structure"
  | "beats"
  | "timeline"
  | "notes";

const VALID_STORY_TABS = new Set<StoryTab>([
  "synopsis",
  "bible",
  "characters",
  "continuity",
  "arcs",
  "structure",
  "beats",
  "timeline",
  "notes",
]);

export function StoryDevelopmentPage() {
  const { id: projectId } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const { dict, locale } = useI18n();
  const isVi = locale === "vi";

  const initialTabParam = searchParams.get("tab") as StoryTab | null;
  const [hub, setHub] = useState<StoryHubOverviewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<StoryTab>(
    initialTabParam && VALID_STORY_TABS.has(initialTabParam)
      ? initialTabParam
      : "synopsis"
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Synopsis state
  const [activeSlot, setActiveSlot] = useState<SynopsisSlot>("logline");
  const [slotText, setSlotText] = useState("");
  const [slotVerLabel, setSlotVerLabel] = useState("");

  // Story Bible state
  const [worldOverview, setWorldOverview] = useState("");
  const [spatialSetting, setSpatialSetting] = useState("");
  const [temporalSetting, setTemporalSetting] = useState("");
  const [mainTheme, setMainTheme] = useState("");
  const [storyRules, setStoryRules] = useState("");
  const [nonNegotiableCanon, setNonNegotiableCanon] = useState("");
  const [elTitle, setElTitle] = useState("");
  const [elCat, setElCat] = useState<StoryElementCategory>("worldbuilding");
  const [elSummary, setElSummary] = useState("");

  // Story Arcs state
  const [arcTitle, setArcTitle] = useState("");
  const [arcType, setArcType] = useState<StoryArcType>("main");
  const [arcStatus, setArcStatus] = useState<StoryArcStatus>("planned");
  const [arcSummary, setArcSummary] = useState("");
  const [arcStart, setArcStart] = useState("");
  const [arcTurn, setArcTurn] = useState("");
  const [arcEnd, setArcEnd] = useState("");

  // Structure state
  const [structName, setStructName] = useState("");
  const [structTemplate, setStructTemplate] =
    useState<StructureType>("three_act");

  // Beat state
  const [beatTitle, setBeatTitle] = useState("");
  const [beatDesc, setBeatDesc] = useState("");
  const [beatStructureId, setBeatStructureId] = useState("");
  const [beatArcId, setBeatArcId] = useState("");
  const [beatSceneId, setBeatSceneId] = useState("");
  const [draggedBeatId, setDraggedBeatId] = useState<string | null>(null);

  // Timeline state
  const [timelineMode, setTimelineMode] = useState<"chronology" | "narrative">(
    "chronology"
  );
  const [evTitle, setEvTitle] = useState("");
  const [evDateLabel, setEvDateLabel] = useState("");
  const [evLocation, setEvLocation] = useState("");
  const [evChron, setEvChron] = useState(1);
  const [evNarr, setEvNarr] = useState(1);
  const [evDesc, setEvDesc] = useState("");

  // Notes state
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [noteCategory, setNoteCategory] = useState("research");
  const [noteSourceUrl, setNoteSourceUrl] = useState("");
  const [noteTagsText, setNoteTagsText] = useState("");

  const loadHub = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    try {
      const data = await desktopApi.story.getHub(projectId);
      setHub(data);
      const currentSlot = data.synopsisSlots.find((s) => s.slot === activeSlot);
      if (currentSlot) setSlotText(currentSlot.content);
      setWorldOverview(data.storyBible.worldOverview);
      setSpatialSetting(data.storyBible.spatialSetting);
      setTemporalSetting(data.storyBible.temporalSetting);
      setMainTheme(data.storyBible.mainTheme);
      setStoryRules(data.storyBible.storyRules);
      setNonNegotiableCanon(data.storyBible.nonNegotiableCanon);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [projectId, activeSlot]);

  useEffect(() => {
    void loadHub();
  }, [loadHub]);

  function selectSlot(slot: SynopsisSlot) {
    setActiveSlot(slot);
    const found = hub?.synopsisSlots.find((s) => s.slot === slot);
    setSlotText(found?.content ?? "");
  }

  async function handleSaveSlot(createVersion: boolean) {
    if (!projectId) return;
    setBusy(true);
    setNotice(null);
    try {
      await desktopApi.story.saveSynopsisSlot({
        projectId,
        slot: activeSlot,
        content: slotText,
        createVersion,
        versionLabel: slotVerLabel.trim() || undefined,
      });
      setSlotVerLabel("");
      setNotice(dict.common.saved);
      await loadHub();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleRestoreSlotVersion(versionId: string) {
    if (!projectId) return;
    setBusy(true);
    try {
      const updated = await desktopApi.story.saveSynopsisSlot({
        projectId,
        slot: activeSlot,
        restoreVersionId: versionId,
      });
      setSlotText(updated.content);
      await loadHub();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveBible(e: React.FormEvent) {
    e.preventDefault();
    if (!projectId) return;
    setBusy(true);
    setNotice(null);
    try {
      await desktopApi.story.updateBible({
        projectId,
        worldOverview,
        spatialSetting,
        temporalSetting,
        mainTheme,
        storyRules,
        nonNegotiableCanon,
      });
      setNotice(dict.common.saved);
      await loadHub();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleAddElement(e: React.FormEvent) {
    e.preventDefault();
    if (!projectId || !elTitle.trim()) return;
    setBusy(true);
    try {
      await desktopApi.story.createElement({
        projectId,
        category: elCat,
        title: elTitle.trim(),
        summary: elSummary.trim(),
      });
      setElTitle("");
      setElSummary("");
      await loadHub();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleAddArc(e: React.FormEvent) {
    e.preventDefault();
    if (!projectId || !arcTitle.trim()) return;
    setBusy(true);
    try {
      await desktopApi.story.createArc({
        projectId,
        title: arcTitle.trim(),
        arcType,
        status: arcStatus,
        summary: arcSummary.trim(),
        startingState: arcStart.trim(),
        turningPoint: arcTurn.trim(),
        endingState: arcEnd.trim(),
      });
      setArcTitle("");
      setArcSummary("");
      setArcStart("");
      setArcTurn("");
      setArcEnd("");
      await loadHub();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleAddStructure(e: React.FormEvent) {
    e.preventDefault();
    if (!projectId || !structName.trim()) return;
    setBusy(true);
    try {
      await desktopApi.story.createStructure({
        projectId,
        name: structName.trim(),
        templateType: structTemplate,
        locale,
      });
      setStructName("");
      await loadHub();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleAddBeat(e: React.FormEvent) {
    e.preventDefault();
    if (!projectId || !beatTitle.trim()) return;
    setBusy(true);
    try {
      await desktopApi.story.createBeat({
        projectId,
        title: beatTitle.trim(),
        description: beatDesc.trim(),
        storyStructureId: beatStructureId || null,
        storyArcId: beatArcId || null,
        sceneId: beatSceneId || null,
      });
      setBeatTitle("");
      setBeatDesc("");
      await loadHub();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function reorderBeatList(nextOrder: StoryBeatDto[]) {
    if (!projectId || nextOrder.length === 0) return;
    setBusy(true);
    try {
      const updated = await desktopApi.story.reorderBeats({
        projectId,
        orderedBeatIds: nextOrder.map((b) => b.id),
      });
      setHub((prev) => (prev ? { ...prev, beats: updated } : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function moveBeat(index: number, delta: -1 | 1) {
    if (!hub) return;
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= hub.beats.length) return;
    const copy = [...hub.beats];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved);
    await reorderBeatList(copy);
  }

  async function handleBeatDrop(targetBeatId: string) {
    if (!hub || !draggedBeatId || draggedBeatId === targetBeatId) return;
    const copy = [...hub.beats];
    const fromIdx = copy.findIndex((b) => b.id === draggedBeatId);
    const toIdx = copy.findIndex((b) => b.id === targetBeatId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    setDraggedBeatId(null);
    await reorderBeatList(copy);
  }

  async function handleAddTimeline(e: React.FormEvent) {
    e.preventDefault();
    if (!projectId || !evTitle.trim()) return;
    setBusy(true);
    try {
      await desktopApi.story.createTimelineEvent({
        projectId,
        title: evTitle.trim(),
        storyDateLabel: evDateLabel.trim(),
        location: evLocation.trim(),
        chronologyOrder: evChron,
        narrativeOrder: evNarr,
        description: evDesc.trim(),
      });
      setEvTitle("");
      setEvDateLabel("");
      setEvLocation("");
      setEvDesc("");
      setEvChron((c) => c + 1);
      setEvNarr((n) => n + 1);
      await loadHub();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!projectId || !noteTitle.trim()) return;
    setBusy(true);
    try {
      const tags = noteTagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      await desktopApi.story.createNote({
        projectId,
        title: noteTitle.trim(),
        content: noteContent.trim(),
        category: noteCategory,
        sourceUrl: noteSourceUrl.trim(),
        tags,
      });
      setNoteTitle("");
      setNoteContent("");
      setNoteSourceUrl("");
      setNoteTagsText("");
      await loadHub();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  if (loading || !hub) {
    return (
      <AppShell pageTitle={dict.story.hubTitle}>
        <div className="p-8 text-sm text-[var(--text-muted)]">
          {error ?? dict.common.loading}
        </div>
      </AppShell>
    );
  }

  const activeSlotDto = hub.synopsisSlots.find((s) => s.slot === activeSlot);
  const sortedTimeline = [...hub.timelineEvents].sort((a, b) =>
    timelineMode === "chronology"
      ? a.chronologyOrder - b.chronologyOrder
      : a.narrativeOrder - b.narrativeOrder
  );

  return (
    <AppShell
      pageTitle={`${hub.project.title} — ${dict.story.hubTitle}`}
      pageSubtitle={dict.story.hubSubtitle}
      headerActions={
        <Link to={`/projects/${hub.project.id}`}>
          <Button size="sm" variant="secondary">
            <ArrowLeft className="h-3.5 w-3.5" />
            {dict.common.back}
          </Button>
        </Link>
      }
    >
      <div className="space-y-5">
        {notice && (
          <div
            className="rounded-lg border px-4 py-2 text-sm"
            style={{
              borderColor: "var(--status-saved)",
              backgroundColor: "var(--status-saved-bg)",
              color: "var(--status-saved)",
            }}
          >
            {notice}
          </div>
        )}
        {error && (
          <div
            className="rounded-lg border px-4 py-2 text-sm"
            style={{
              borderColor: "var(--status-danger)",
              backgroundColor: "var(--status-danger-bg)",
              color: "var(--status-danger)",
            }}
          >
            {error}
          </div>
        )}

        <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-subtle)] pb-2">
          {(
            [
              ["synopsis", dict.story.tabs.loglineSynopsis],
              ["bible", dict.story.tabs.storyBible],
              ["characters", dict.story.tabs.characters],
              ["continuity", dict.story.tabs.continuity],
              ["arcs", isVi ? "Tuyến truyện (Arcs)" : "Story Arcs"],
              ["structure", dict.story.tabs.structure],
              ["beats", dict.story.tabs.beatSheet],
              ["timeline", dict.story.tabs.timeline],
              ["notes", dict.story.tabs.notes],
            ] as Array<[StoryTab, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === key
                  ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                  : "bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* 1. Logline & Synopsis */}
        {tab === "synopsis" && (
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 lg:col-span-2">
              <div className="flex flex-wrap gap-1.5">
                {hub.synopsisSlots.map((s) => (
                  <button
                    key={s.slot}
                    type="button"
                    onClick={() => selectSlot(s.slot)}
                    className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium ${
                      activeSlot === s.slot
                        ? "border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]"
                        : "border-[var(--border-subtle)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {dict.story.synopsis.slots[s.slot]}
                  </button>
                ))}
              </div>

              {activeSlot === "logline" && (
                <p className="text-xs text-[var(--text-muted)]">
                  {dict.story.synopsis.loglineSyncHint}
                </p>
              )}

              <TextArea
                rows={10}
                value={slotText}
                onChange={(e) => setSlotText(e.target.value)}
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TextInput
                    value={slotVerLabel}
                    onChange={(e) => setSlotVerLabel(e.target.value)}
                    placeholder={dict.story.synopsis.versionLabelPlaceholder}
                    className="w-48"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void handleSaveSlot(true)}
                  >
                    <History className="h-3.5 w-3.5" />
                    {dict.story.synopsis.saveNewVersion}
                  </Button>
                </div>
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() => void handleSaveSlot(false)}
                >
                  <Save className="h-3.5 w-3.5" />
                  {dict.story.synopsis.saveDraft}
                </Button>
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {dict.documents.versionHistory} ({activeSlotDto?.versions.length ?? 0})
              </h3>
              <div className="space-y-2">
                {activeSlotDto?.versions.map((v) => (
                  <div
                    key={v.id}
                    className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <Badge tone="neutral">v{v.versionNumber}</Badge>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => void handleRestoreSlotVersion(v.id)}
                      >
                        <RotateCcw className="h-3 w-3" />
                      </Button>
                    </div>
                    <div className="mt-1 font-medium">{v.label}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {formatDateTime(v.createdAt, locale)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 2. Story Bible & Elements */}
        {tab === "bible" && (
          <div className="space-y-6">
            <form
              onSubmit={(e) => void handleSaveBible(e)}
              className="grid gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:grid-cols-2"
            >
              <div className="sm:col-span-2">
                <FieldLabel>{isVi ? "Tổng quan thế giới" : "World Overview"}</FieldLabel>
                <TextArea
                  rows={3}
                  value={worldOverview}
                  onChange={(e) => setWorldOverview(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel>{isVi ? "Không gian" : "Spatial Setting"}</FieldLabel>
                <TextInput
                  value={spatialSetting}
                  onChange={(e) => setSpatialSetting(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel>{isVi ? "Thời gian" : "Temporal Setting"}</FieldLabel>
                <TextInput
                  value={temporalSetting}
                  onChange={(e) => setTemporalSetting(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel>{isVi ? "Chủ đề chính" : "Main Theme"}</FieldLabel>
                <TextArea
                  rows={2}
                  value={mainTheme}
                  onChange={(e) => setMainTheme(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel>{isVi ? "Quy luật câu chuyện" : "Story Rules"}</FieldLabel>
                <TextArea
                  rows={2}
                  value={storyRules}
                  onChange={(e) => setStoryRules(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <FieldLabel>{isVi ? "Canon bất khả xâm phạm" : "Non-negotiable Canon"}</FieldLabel>
                <TextArea
                  rows={2}
                  value={nonNegotiableCanon}
                  onChange={(e) => setNonNegotiableCanon(e.target.value)}
                />
              </div>
              <div className="flex justify-end sm:col-span-2">
                <Button type="submit" size="sm" disabled={busy}>
                  <Save className="h-3.5 w-3.5" />
                  {dict.common.save}
                </Button>
              </div>
            </form>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
              <h3 className="text-sm font-semibold">
                {isVi ? "Thành tố Story Bible" : "Story Elements"}
              </h3>
              <form
                onSubmit={(e) => void handleAddElement(e)}
                className="mt-3 grid gap-2 sm:grid-cols-4"
              >
                <SelectInput
                  value={elCat}
                  onChange={(e) =>
                    setElCat(e.target.value as StoryElementCategory)
                  }
                >
                  {STORY_ELEMENT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </SelectInput>
                <TextInput
                  value={elTitle}
                  onChange={(e) => setElTitle(e.target.value)}
                  placeholder={isVi ? "Tên thành tố..." : "Element title..."}
                />
                <TextInput
                  value={elSummary}
                  onChange={(e) => setElSummary(e.target.value)}
                  placeholder={isVi ? "Tóm tắt..." : "Summary..."}
                />
                <Button type="submit" size="sm" disabled={busy || !elTitle.trim()}>
                  <Plus className="h-3.5 w-3.5" />
                  {dict.common.create}
                </Button>
              </form>

              <div className="mt-4 space-y-2">
                {hub.storyElements.map((el) => (
                  <div
                    key={el.id}
                    className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
                  >
                    <div>
                      <Badge tone="neutral">{el.category}</Badge>{" "}
                      <span className="font-medium">{el.title}</span>
                      {el.summary && (
                        <span className="ml-2 text-xs text-[var(--text-muted)]">
                          — {el.summary}
                        </span>
                      )}
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        void desktopApi.story
                          .deleteElement(hub.project.id, el.id)
                          .then(loadHub)
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 3. Story Arcs */}
        {tab === "arcs" && (
          <div className="space-y-5">
            <form
              onSubmit={(e) => void handleAddArc(e)}
              className="grid gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:grid-cols-3"
            >
              <TextInput
                value={arcTitle}
                onChange={(e) => setArcTitle(e.target.value)}
                placeholder={isVi ? "Tên tuyến truyện (Arc)..." : "Story Arc title..."}
              />
              <SelectInput
                value={arcType}
                onChange={(e) => setArcType(e.target.value as StoryArcType)}
              >
                {STORY_ARC_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </SelectInput>
              <SelectInput
                value={arcStatus}
                onChange={(e) => setArcStatus(e.target.value as StoryArcStatus)}
              >
                {STORY_ARC_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </SelectInput>
              <TextInput
                value={arcStart}
                onChange={(e) => setArcStart(e.target.value)}
                placeholder={isVi ? "Trạng thái đầu" : "Starting state"}
              />
              <TextInput
                value={arcTurn}
                onChange={(e) => setArcTurn(e.target.value)}
                placeholder={isVi ? "Bước ngoặt" : "Turning point"}
              />
              <TextInput
                value={arcEnd}
                onChange={(e) => setArcEnd(e.target.value)}
                placeholder={isVi ? "Trạng thái kết" : "Ending state"}
              />
              <div className="sm:col-span-2">
                <TextInput
                  value={arcSummary}
                  onChange={(e) => setArcSummary(e.target.value)}
                  placeholder={isVi ? "Tóm tắt tuyến..." : "Arc summary..."}
                />
              </div>
              <Button type="submit" size="sm" disabled={busy || !arcTitle.trim()}>
                <Plus className="h-3.5 w-3.5" />
                {isVi ? "Thêm Arc" : "Add Story Arc"}
              </Button>
            </form>

            <div className="space-y-3">
              {hub.storyArcs.map((arc) => (
                <div
                  key={arc.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge tone="accent">{arc.arcType}</Badge>
                      <Badge tone="neutral">{arc.status}</Badge>
                      <span className="font-semibold">{arc.title}</span>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        void desktopApi.story
                          .deleteArc(hub.project.id, arc.id)
                          .then(loadHub)
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  {arc.summary && (
                    <p className="mt-2 text-xs text-[var(--text-secondary)]">
                      {arc.summary}
                    </p>
                  )}
                  <div className="mt-2 grid gap-2 text-xs text-[var(--text-muted)] sm:grid-cols-3">
                    <div>Start: {arc.startingState || "—"}</div>
                    <div>Turning: {arc.turningPoint || "—"}</div>
                    <div>End: {arc.endingState || "—"}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4. Story Structures */}
        {tab === "structure" && (
          <div className="space-y-5">
            <form
              onSubmit={(e) => void handleAddStructure(e)}
              className="flex flex-wrap gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
            >
              <div className="min-w-[200px] flex-1">
                <TextInput
                  value={structName}
                  onChange={(e) => setStructName(e.target.value)}
                  placeholder={isVi ? "Tên cấu trúc kịch bản..." : "Structure name..."}
                />
              </div>
              <div className="w-56">
                <SelectInput
                  value={structTemplate}
                  onChange={(e) =>
                    setStructTemplate(e.target.value as StructureType)
                  }
                >
                  {STRUCTURE_TYPES.map((st) => (
                    <option key={st} value={st}>
                      {dict.projects.structures[st]}
                    </option>
                  ))}
                </SelectInput>
              </div>
              <Button type="submit" size="sm" disabled={busy || !structName.trim()}>
                <Plus className="h-3.5 w-3.5" />
                {dict.common.create}
              </Button>
            </form>

            <div className="space-y-4">
              {hub.structures.map((st) => (
                <div
                  key={st.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <Badge tone="accent">{st.templateType}</Badge>
                      <h3 className="mt-1 text-base font-semibold">{st.name}</h3>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        void desktopApi.story
                          .deleteStructure(hub.project.id, st.id)
                          .then(loadHub)
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {st.sections.map((sec) => (
                      <div
                        key={sec.key}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-xs"
                      >
                        <div className="font-semibold text-[var(--text-primary)]">
                          {sec.title}
                        </div>
                        <div className="mt-1 text-[var(--text-muted)]">
                          {sec.purpose}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 5. Beat Sheet */}
        {tab === "beats" && (
          <div className="space-y-5">
            <form
              onSubmit={(e) => void handleAddBeat(e)}
              className="grid gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:grid-cols-4"
            >
              <TextInput
                value={beatTitle}
                onChange={(e) => setBeatTitle(e.target.value)}
                placeholder={isVi ? "Tên Beat..." : "Beat title..."}
              />
              <SelectInput
                value={beatStructureId}
                onChange={(e) => setBeatStructureId(e.target.value)}
              >
                <option value="">{isVi ? "Cấu trúc..." : "Structure..."}</option>
                {hub.structures.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))}
              </SelectInput>
              <SelectInput
                value={beatArcId}
                onChange={(e) => setBeatArcId(e.target.value)}
              >
                <option value="">{isVi ? "Tuyến Arc..." : "Story Arc..."}</option>
                {hub.storyArcs.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
              </SelectInput>
              <SelectInput
                value={beatSceneId}
                onChange={(e) => setBeatSceneId(e.target.value)}
              >
                <option value="">{isVi ? "Gắn Cảnh..." : "Link Scene..."}</option>
                {hub.sceneOptions.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    #{sc.sceneNumber} {sc.heading}
                  </option>
                ))}
              </SelectInput>
              <div className="sm:col-span-3">
                <TextInput
                  value={beatDesc}
                  onChange={(e) => setBeatDesc(e.target.value)}
                  placeholder={isVi ? "Mô tả diễn biến..." : "Beat description..."}
                />
              </div>
              <Button type="submit" size="sm" disabled={busy || !beatTitle.trim()}>
                <Plus className="h-3.5 w-3.5" />
                {isVi ? "Thêm Beat" : "Add Beat"}
              </Button>
            </form>

            <div className="space-y-2">
              {hub.beats.map((b, idx) => (
                <div
                  key={b.id}
                  draggable
                  onDragStart={() => setDraggedBeatId(b.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => void handleBeatDrop(b.id)}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge tone="neutral">#{idx + 1}</Badge>
                      <span className="font-semibold text-[var(--text-primary)]">
                        {b.title}
                      </span>
                    </div>
                    {b.description && (
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        {b.description}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={idx === 0 || busy}
                      onClick={() => void moveBeat(idx, -1)}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={idx === hub.beats.length - 1 || busy}
                      onClick={() => void moveBeat(idx, 1)}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        void desktopApi.story
                          .deleteBeat(hub.project.id, b.id)
                          .then(loadHub)
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 6. Dual Timeline */}
        {tab === "timeline" && (
          <div className="space-y-5">
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant={timelineMode === "chronology" ? "primary" : "secondary"}
                onClick={() => setTimelineMode("chronology")}
              >
                {isVi ? "Thứ tự Thời gian (Chronology)" : "Chronology Order"}
              </Button>
              <Button
                size="sm"
                variant={timelineMode === "narrative" ? "primary" : "secondary"}
                onClick={() => setTimelineMode("narrative")}
              >
                {isVi ? "Thứ tự Kể chuyện (Narrative)" : "Narrative Order"}
              </Button>
            </div>

            <form
              onSubmit={(e) => void handleAddTimeline(e)}
              className="grid gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:grid-cols-6"
            >
              <div className="sm:col-span-2">
                <TextInput
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  placeholder={isVi ? "Sự kiện..." : "Event title..."}
                />
              </div>
              <TextInput
                value={evDateLabel}
                onChange={(e) => setEvDateLabel(e.target.value)}
                placeholder={isVi ? "Mốc thời gian..." : "Date label..."}
              />
              <TextInput
                value={evLocation}
                onChange={(e) => setEvLocation(e.target.value)}
                placeholder={isVi ? "Địa điểm..." : "Location..."}
              />
              <TextInput
                type="number"
                value={evChron}
                onChange={(e) => setEvChron(Number(e.target.value) || 0)}
                title="Chronology Order"
              />
              <TextInput
                type="number"
                value={evNarr}
                onChange={(e) => setEvNarr(Number(e.target.value) || 0)}
                title="Narrative Order"
              />
              <div className="sm:col-span-5">
                <TextInput
                  value={evDesc}
                  onChange={(e) => setEvDesc(e.target.value)}
                  placeholder={isVi ? "Mô tả sự kiện..." : "Description..."}
                />
              </div>
              <Button type="submit" size="sm" disabled={busy || !evTitle.trim()}>
                <Plus className="h-3.5 w-3.5" />
                {dict.common.create}
              </Button>
            </form>

            <div className="space-y-2">
              {sortedTimeline.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="accent">
                        C:{ev.chronologyOrder} / N:{ev.narrativeOrder}
                      </Badge>
                      {ev.storyDateLabel && (
                        <Badge tone="neutral">{ev.storyDateLabel}</Badge>
                      )}
                      <span className="font-semibold">{ev.title}</span>
                    </div>
                    {ev.description && (
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        {ev.description}
                      </p>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      void desktopApi.story
                        .deleteTimelineEvent(hub.project.id, ev.id)
                        .then(loadHub)
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Characters & Relationship Graph */}
        {tab === "characters" && (
          <CharactersPanel projectId={hub.project.id} />
        )}

        {/* Continuity Tracker & Matrix */}
        {tab === "continuity" && (
          <ContinuityPanel projectId={hub.project.id} />
        )}

        {/* 7. Notes & Research */}
        {tab === "notes" && (
          <div className="space-y-5">
            <form
              onSubmit={(e) => void handleAddNote(e)}
              className="grid gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:grid-cols-3"
            >
              <TextInput
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder={isVi ? "Tiêu đề ghi chú..." : "Note title..."}
              />
              <TextInput
                value={noteCategory}
                onChange={(e) => setNoteCategory(e.target.value)}
                placeholder={isVi ? "Nhóm..." : "Category..."}
              />
              <TextInput
                value={noteTagsText}
                onChange={(e) => setNoteTagsText(e.target.value)}
                placeholder="tag1, tag2"
              />
              <div className="sm:col-span-2">
                <TextArea
                  rows={2}
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder={isVi ? "Nội dung nghiên cứu..." : "Research content..."}
                />
              </div>
              <div className="space-y-2">
                <TextInput
                  value={noteSourceUrl}
                  onChange={(e) => setNoteSourceUrl(e.target.value)}
                  placeholder="https://..."
                />
                <Button
                  type="submit"
                  size="sm"
                  className="w-full"
                  disabled={busy || !noteTitle.trim()}
                >
                  <Plus className="h-3.5 w-3.5" />
                  {dict.common.create}
                </Button>
              </div>
            </form>

            <div className="space-y-2">
              {hub.notes.map((n) => (
                <div
                  key={n.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="neutral">{n.category}</Badge>
                      <span className="font-semibold">{n.title}</span>
                      {n.tags.map((t) => (
                        <Badge key={t} tone="accent">
                          #{t}
                        </Badge>
                      ))}
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        void desktopApi.story
                          .deleteNote(hub.project.id, n.id)
                          .then(loadHub)
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  {n.content && (
                    <p className="mt-2 whitespace-pre-wrap text-xs text-[var(--text-secondary)]">
                      {n.content}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
