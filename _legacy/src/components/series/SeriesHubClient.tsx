"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Film,
  GripVertical,
  Hash,
  Layers,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import {
  AppShell,
  type AppShellUser,
  type AppShellWorkspace,
} from "@/components/layout/AppShell";
import { useI18n } from "@/components/providers/I18nProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/FormFields";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import type { Dictionary } from "@/i18n";
import { PROJECT_STATUSES, type ProjectStatus } from "@/lib/domain/enums";

interface EpisodeSummary {
  id: string;
  seasonId: string;
  episodeNumber: number;
  title: string;
  logline: string;
  synopsis: string;
  mainConflict: string;
  characterFocus: string[];
  storyArc: string;
  status: string;
  notes: string;
  sortOrder: number;
  primaryScreenplay: {
    id: string;
    title: string;
    pageCount: number;
    wordCount: number;
    sceneCount: number;
    _count: { versions: number };
  } | null;
  _count: {
    beats: number;
    timelineEvents: number;
    notesRel: number;
  };
}

interface SeasonData {
  id: string;
  seasonNumber: number;
  title: string;
  logline: string;
  synopsis: string;
  seasonArc: string;
  notes: string;
  episodes: EpisodeSummary[];
}

export function SeriesHubClient({
  user,
  workspace,
  project,
}: {
  user: AppShellUser;
  workspace: AppShellWorkspace;
  project: { id: string; title: string };
}) {
  const { dict } = useI18n();
  const [seasons, setSeasons] = useState<SeasonData[]>([]);
  const [characters, setCharacters] = useState<
    Array<{ id: string; name: string; role: string }>
  >([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string | null>(null);
  const [viewTab, setViewTab] = useState<
    "episodes" | "continuity" | "matrix"
  >("episodes");
  const [loading, setLoading] = useState(true);

  // Season editor
  const [seasonDraft, setSeasonDraft] = useState<SeasonData | null>(null);
  const [savingSeason, setSavingSeason] = useState(false);

  // Create Season modal
  const [newSeasonOpen, setNewSeasonOpen] = useState(false);
  const [newSeasonTitle, setNewSeasonTitle] = useState("");
  const [newSeasonArc, setNewSeasonArc] = useState("");

  // Create Episode form
  const [newEpTitle, setNewEpTitle] = useState("");
  const [newEpArc, setNewEpArc] = useState("");
  const [newEpConflict, setNewEpConflict] = useState("");
  const [newEpStatus, setNewEpStatus] = useState<ProjectStatus>("idea");
  const [creatingEp, setCreatingEp] = useState(false);

  const [draggedEpId, setDraggedEpId] = useState<string | null>(null);
  const [deleteEpTarget, setDeleteEpTarget] = useState<EpisodeSummary | null>(
    null
  );

  const loadSeasons = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/projects/${project.id}/seasons`);
      if (res.ok) {
        const data = await res.json();
        const list: SeasonData[] = data.seasons || [];
        setSeasons(list);
        setCharacters(data.characters || []);
        setSelectedSeasonId((prev) =>
          prev && list.some((s) => s.id === prev) ? prev : list[0]?.id ?? null
        );
      }
    } finally {
      setLoading(false);
    }
  }, [project.id]);

  useEffect(() => {
    loadSeasons();
  }, [loadSeasons]);

  const activeSeason = useMemo(
    () => seasons.find((s) => s.id === selectedSeasonId) ?? null,
    [seasons, selectedSeasonId]
  );

  useEffect(() => {
    setSeasonDraft(activeSeason ? structuredClone(activeSeason) : null);
  }, [activeSeason]);

  async function handleCreateSeason(e: React.FormEvent) {
    e.preventDefault();
    if (!newSeasonTitle.trim()) return;
    const res = await fetch(`/api/projects/${project.id}/seasons`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newSeasonTitle.trim(),
        seasonArc: newSeasonArc.trim(),
      }),
    });
    if (res.ok) {
      const { season } = await res.json();
      setNewSeasonOpen(false);
      setNewSeasonTitle("");
      setNewSeasonArc("");
      await loadSeasons();
      setSelectedSeasonId(season.id);
    }
  }

  async function handleSaveSeason(e: React.FormEvent) {
    e.preventDefault();
    if (!seasonDraft) return;
    setSavingSeason(true);
    try {
      const res = await fetch(
        `/api/projects/${project.id}/seasons/${seasonDraft.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            seasonNumber: Number(seasonDraft.seasonNumber),
            title: seasonDraft.title,
            logline: seasonDraft.logline,
            synopsis: seasonDraft.synopsis,
            seasonArc: seasonDraft.seasonArc,
            notes: seasonDraft.notes,
          }),
        }
      );
      if (res.ok) await loadSeasons();
    } finally {
      setSavingSeason(false);
    }
  }

  async function handleCreateEpisode(e: React.FormEvent) {
    e.preventDefault();
    if (!activeSeason || !newEpTitle.trim()) return;
    setCreatingEp(true);
    try {
      const res = await fetch(
        `/api/projects/${project.id}/seasons/${activeSeason.id}/episodes`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: newEpTitle.trim(),
            storyArc: newEpArc.trim(),
            mainConflict: newEpConflict.trim(),
            status: newEpStatus,
          }),
        }
      );
      if (res.ok) {
        setNewEpTitle("");
        setNewEpArc("");
        setNewEpConflict("");
        await loadSeasons();
      }
    } finally {
      setCreatingEp(false);
    }
  }

  async function persistEpisodeOrder(orderedIds: string[], renumber = false) {
    if (!activeSeason) return;
    const res = await fetch(
      `/api/projects/${project.id}/seasons/${activeSeason.id}/episodes/reorder`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderedEpisodeIds: orderedIds, renumber }),
      }
    );
    if (res.ok) await loadSeasons();
  }

  function handleDropEpisode(targetId: string) {
    if (!activeSeason || !draggedEpId || draggedEpId === targetId) {
      setDraggedEpId(null);
      return;
    }
    const eps = [...activeSeason.episodes];
    const fromIdx = eps.findIndex((e) => e.id === draggedEpId);
    const toIdx = eps.findIndex((e) => e.id === targetId);
    if (fromIdx === -1 || toIdx === -1) {
      setDraggedEpId(null);
      return;
    }
    const [removed] = eps.splice(fromIdx, 1);
    eps.splice(toIdx, 0, removed);
    setDraggedEpId(null);
    persistEpisodeOrder(
      eps.map((e) => e.id),
      true
    );
  }

  function moveEpisode(idx: number, delta: -1 | 1) {
    if (!activeSeason) return;
    const eps = [...activeSeason.episodes];
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= eps.length) return;
    const [removed] = eps.splice(idx, 1);
    eps.splice(nextIdx, 0, removed);
    persistEpisodeOrder(
      eps.map((e) => e.id),
      true
    );
  }

  async function handleDeleteEpisode() {
    if (!deleteEpTarget) return;
    const res = await fetch(
      `/api/projects/${project.id}/episodes/${deleteEpTarget.id}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setDeleteEpTarget(null);
      await loadSeasons();
    }
  }

  const charNameMap = useMemo(() => {
    const m = new Map<string, string>();
    characters.forEach((c) => m.set(c.id, c.name));
    return m;
  }, [characters]);

  const arcGroups = useMemo(() => {
    if (!activeSeason) return [];
    const groups = new Map<string, EpisodeSummary[]>();
    for (const ep of activeSeason.episodes) {
      const key = ep.storyArc.trim() || dict.series.unassignedArc;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(ep);
    }
    return Array.from(groups.entries());
  }, [activeSeason, dict.series.unassignedArc]);

  return (
    <AppShell
      user={user}
      workspace={workspace}
      pageTitle={`${project.title} — ${dict.series.hubTitle}`}
      pageSubtitle={dict.series.hubSubtitle}
      headerActions={
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="primary"
            onClick={() => setNewSeasonOpen(true)}
          >
            <Plus className="h-3.5 w-3.5" />
            {dict.series.addSeason}
          </Button>
          <Link href={`/projects/${project.id}`}>
            <Button size="sm" variant="ghost">
              <ArrowLeft className="h-3.5 w-3.5" />
              {dict.editor.backToProject}
            </Button>
          </Link>
        </div>
      }
    >
      {loading ? (
        <div className="text-sm text-[var(--text-muted)]">
          {dict.common.loading}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Season Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            {seasons.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedSeasonId(s.id)}
                className={`inline-flex items-center gap-2 rounded-md border px-3.5 py-2 text-xs font-medium cursor-pointer ${
                  s.id === selectedSeasonId
                    ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>
                  {s.title} ({s.episodes.length})
                </span>
              </button>
            ))}
          </div>

          {activeSeason && seasonDraft && (
            <>
              {/* Season Metadata Card */}
              <form
                onSubmit={handleSaveSeason}
                className="space-y-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
              >
                <div className="grid gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-2">
                    <Input
                      label={dict.series.seasonNumber}
                      type="number"
                      min={1}
                      value={seasonDraft.seasonNumber}
                      onChange={(e) =>
                        setSeasonDraft({
                          ...seasonDraft,
                          seasonNumber: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <Input
                      label={dict.series.seasonTitle}
                      required
                      value={seasonDraft.title}
                      onChange={(e) =>
                        setSeasonDraft({
                          ...seasonDraft,
                          title: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className="sm:col-span-6">
                    <Input
                      label={dict.series.seasonArc}
                      value={seasonDraft.seasonArc}
                      onChange={(e) =>
                        setSeasonDraft({
                          ...seasonDraft,
                          seasonArc: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Textarea
                    label={dict.series.seasonLogline}
                    rows={2}
                    value={seasonDraft.logline}
                    onChange={(e) =>
                      setSeasonDraft({
                        ...seasonDraft,
                        logline: e.target.value,
                      })
                    }
                  />
                  <Textarea
                    label={dict.series.seasonSynopsis}
                    rows={2}
                    value={seasonDraft.synopsis}
                    onChange={(e) =>
                      setSeasonDraft({
                        ...seasonDraft,
                        synopsis: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    size="sm"
                    variant="secondary"
                    disabled={savingSeason}
                  >
                    <Save className="h-3.5 w-3.5" />
                    {savingSeason
                      ? dict.common.saving
                      : dict.series.saveSeason}
                  </Button>
                </div>
              </form>

              {/* View Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)]">
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      ["episodes", dict.series.episodesBoardTab],
                      ["continuity", dict.series.continuityTab],
                      ["matrix", dict.series.characterArcMatrixTab],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setViewTab(key)}
                      className={`border-b-2 px-4 py-2 text-xs sm:text-sm font-medium cursor-pointer ${
                        viewTab === key
                          ? "border-[var(--accent-primary)] text-[var(--text-primary)]"
                          : "border-transparent text-[var(--text-secondary)]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {viewTab === "episodes" && activeSeason.episodes.length > 1 && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      persistEpisodeOrder(
                        activeSeason.episodes.map((e) => e.id),
                        true
                      )
                    }
                  >
                    <Hash className="h-3.5 w-3.5" />
                    {dict.series.renumberEpisodes}
                  </Button>
                )}
              </div>

              {viewTab === "episodes" && (
                <div className="space-y-5">
                  <form
                    onSubmit={handleCreateEpisode}
                    className="grid gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:grid-cols-12"
                  >
                    <div className="sm:col-span-4">
                      <Input
                        label={dict.series.episodeTitle}
                        required
                        value={newEpTitle}
                        onChange={(e) => setNewEpTitle(e.target.value)}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <Input
                        label={dict.series.storyArc}
                        value={newEpArc}
                        onChange={(e) => setNewEpArc(e.target.value)}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <Input
                        label={dict.series.mainConflict}
                        value={newEpConflict}
                        onChange={(e) => setNewEpConflict(e.target.value)}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Select
                        label={dict.series.episodeStatus}
                        value={newEpStatus}
                        onChange={(e) =>
                          setNewEpStatus(e.target.value as ProjectStatus)
                        }
                      >
                        {PROJECT_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {dict.projects.statuses[s]}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="flex justify-end sm:col-span-12">
                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        disabled={creatingEp}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {dict.series.addEpisode}
                      </Button>
                    </div>
                  </form>

                  {activeSeason.episodes.length === 0 ? (
                    <div className="rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-muted)]">
                      {dict.series.noEpisodesYet}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {activeSeason.episodes.map((ep, idx) => {
                        const statusLabel =
                          dict.projects.statuses[
                            ep.status as keyof Dictionary["projects"]["statuses"]
                          ] || ep.status;

                        return (
                          <div
                            key={ep.id}
                            draggable
                            onDragStart={() => setDraggedEpId(ep.id)}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={() => handleDropEpisode(ep.id)}
                            className="flex flex-col gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <GripVertical className="h-4 w-4 text-[var(--text-muted)] cursor-grab" />
                                <Badge>
                                  {dict.series.episodeNumber} {ep.episodeNumber}
                                </Badge>
                                <Link
                                  href={`/projects/${project.id}/series/episodes/${ep.id}`}
                                  className="text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
                                >
                                  {ep.title}
                                </Link>
                                <Badge tone="accent">{statusLabel}</Badge>
                                {ep.storyArc && (
                                  <Badge tone="saved">{ep.storyArc}</Badge>
                                )}
                              </div>

                              {(ep.logline || ep.mainConflict) && (
                                <p className="text-xs text-[var(--text-secondary)]">
                                  {ep.logline || ep.mainConflict}
                                </p>
                              )}

                              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)]">
                                {ep.primaryScreenplay && (
                                  <span>
                                    {ep.primaryScreenplay.pageCount}{" "}
                                    {dict.dashboard.pagesCount} ·{" "}
                                    {ep.primaryScreenplay.wordCount}{" "}
                                    {dict.dashboard.wordsCount} ·{" "}
                                    {ep.primaryScreenplay._count.versions}{" "}
                                    {dict.series.versionsCount}
                                  </span>
                                )}
                                {ep.characterFocus.length > 0 && (
                                  <span>
                                    {dict.series.characterFocus}:{" "}
                                    {ep.characterFocus
                                      .map((cid) => charNameMap.get(cid) || cid)
                                      .join(", ")}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => moveEpisode(idx, -1)}
                                disabled={idx === 0}
                                className="rounded p-1.5 hover:bg-[var(--bg-muted)] disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveEpisode(idx, 1)}
                                disabled={
                                  idx === activeSeason.episodes.length - 1
                                }
                                className="rounded p-1.5 hover:bg-[var(--bg-muted)] disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <Link
                                href={`/projects/${project.id}/series/episodes/${ep.id}`}
                              >
                                <Button size="sm" variant="secondary">
                                  {dict.series.openEpisodeWorkspace}
                                </Button>
                              </Link>
                              {ep.primaryScreenplay && (
                                <Link
                                  href={`/projects/${project.id}/screenplay/${ep.primaryScreenplay.id}`}
                                >
                                  <Button size="sm" variant="primary">
                                    <Film className="h-3.5 w-3.5" />
                                    {dict.series.openEpisodeScreenplay}
                                  </Button>
                                </Link>
                              )}
                              <button
                                type="button"
                                onClick={() => setDeleteEpTarget(ep)}
                                className="rounded p-1.5 text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)] cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {viewTab === "continuity" && (
                <div className="space-y-6">
                  {/* Continuity Table */}
                  <div className="overflow-x-auto rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]">
                          <th className="px-3 py-2.5">#</th>
                          <th className="px-3 py-2.5">{dict.series.episodeTitle}</th>
                          <th className="px-3 py-2.5">{dict.series.episodeStatus}</th>
                          <th className="px-3 py-2.5">{dict.series.storyArc}</th>
                          <th className="px-3 py-2.5">{dict.series.mainConflict}</th>
                          <th className="px-3 py-2.5">{dict.series.characterFocus}</th>
                          <th className="px-3 py-2.5">Beats</th>
                          <th className="px-3 py-2.5">Script</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {activeSeason.episodes.map((ep) => (
                          <tr key={ep.id} className="hover:bg-[var(--bg-canvas)]/50">
                            <td className="px-3 py-2.5 font-mono font-semibold">
                              {ep.episodeNumber}
                            </td>
                            <td className="px-3 py-2.5 font-medium">
                              <Link
                                href={`/projects/${project.id}/series/episodes/${ep.id}`}
                                className="text-[var(--accent-primary)] hover:underline"
                              >
                                {ep.title}
                              </Link>
                            </td>
                            <td className="px-3 py-2.5">
                              <Badge>
                                {dict.projects.statuses[
                                  ep.status as keyof Dictionary["projects"]["statuses"]
                                ] || ep.status}
                              </Badge>
                            </td>
                            <td className="px-3 py-2.5">{ep.storyArc || "—"}</td>
                            <td className="px-3 py-2.5 max-w-xs truncate">
                              {ep.mainConflict || ep.logline || "—"}
                            </td>
                            <td className="px-3 py-2.5">
                              {ep.characterFocus.length > 0
                                ? ep.characterFocus
                                    .map((cid) => charNameMap.get(cid) || cid)
                                    .join(", ")
                                : "—"}
                            </td>
                            <td className="px-3 py-2.5">{ep._count.beats}</td>
                            <td className="px-3 py-2.5">
                              {ep.primaryScreenplay ? (
                                <Link
                                  href={`/projects/${project.id}/screenplay/${ep.primaryScreenplay.id}`}
                                  className="text-[var(--accent-primary)] hover:underline"
                                >
                                  {ep.primaryScreenplay.pageCount}p /{" "}
                                  {ep.primaryScreenplay.wordCount}w
                                </Link>
                              ) : (
                                "—"
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Multi-Episode Story Arc Grouping */}
                  <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                    <h3 className="mb-3 text-sm font-semibold">
                      {dict.series.storyArcsSummary}
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {arcGroups.map(([arcName, eps]) => (
                        <div
                          key={arcName}
                          className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-xs"
                        >
                          <div className="flex items-center justify-between font-semibold">
                            <span>{arcName}</span>
                            <Badge tone="accent">
                              {eps.length} {dict.series.arcCountEpisodes}
                            </Badge>
                          </div>
                          <div className="mt-2 space-y-1 text-[var(--text-secondary)]">
                            {eps.map((e) => (
                              <div key={e.id}>
                                Ep {e.episodeNumber}: {e.title}
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {viewTab === "matrix" && (
                <div className="space-y-3">
                  <p className="text-xs text-[var(--text-secondary)]">
                    {dict.series.matrixHint}
                  </p>
                  <div className="overflow-x-auto rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                          <th className="px-3 py-2.5">
                            {dict.story.characters.name}
                          </th>
                          {activeSeason.episodes.map((ep) => (
                            <th key={ep.id} className="px-3 py-2.5 text-center">
                              Ep {ep.episodeNumber}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {characters.map((ch) => (
                          <tr key={ch.id}>
                            <td className="px-3 py-2 font-medium">{ch.name}</td>
                            {activeSeason.episodes.map((ep) => {
                              const focused = ep.characterFocus.includes(ch.id);
                              return (
                                <td
                                  key={ep.id}
                                  className="px-3 py-2 text-center"
                                >
                                  {focused ? (
                                    <Check className="mx-auto h-4 w-4 text-[var(--status-saved)]" />
                                  ) : (
                                    <span className="text-[var(--text-muted)]">
                                      ·
                                    </span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      <Modal
        open={newSeasonOpen}
        title={dict.series.addSeason}
        onClose={() => setNewSeasonOpen(false)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateSeason} className="space-y-3.5">
          <Input
            label={dict.series.seasonTitle}
            required
            value={newSeasonTitle}
            onChange={(e) => setNewSeasonTitle(e.target.value)}
          />
          <Textarea
            label={dict.series.seasonArc}
            rows={3}
            value={newSeasonArc}
            onChange={(e) => setNewSeasonArc(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setNewSeasonOpen(false)}
            >
              {dict.common.cancel}
            </Button>
            <Button type="submit" variant="primary">
              {dict.common.create}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteEpTarget)}
        title={dict.common.delete}
        message={deleteEpTarget?.title || ""}
        confirmLabel={dict.common.delete}
        cancelLabel={dict.common.cancel}
        danger
        onConfirm={handleDeleteEpisode}
        onCancel={() => setDeleteEpTarget(null)}
      />
    </AppShell>
  );
}
