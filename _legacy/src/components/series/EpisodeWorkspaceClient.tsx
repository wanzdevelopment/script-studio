"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Film, Plus, Save, Trash2 } from "lucide-react";
import { ExportModal } from "@/components/io/ExportModal";
import {
  AppShell,
  type AppShellUser,
  type AppShellWorkspace,
} from "@/components/layout/AppShell";
import { useI18n } from "@/components/providers/I18nProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/FormFields";
import { PROJECT_STATUSES } from "@/lib/domain/enums";

interface EpisodePayload {
  episode: {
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
    season: { id: string; seasonNumber: number; title: string };
    project: { id: string; title: string };
    screenplays: Array<{
      id: string;
      title: string;
      pageCount: number;
      wordCount: number;
      sceneCount: number;
      versions: Array<{
        id: string;
        versionNumber: number;
        label: string;
        isCurrent: boolean;
      }>;
      scenes: Array<{ id: string; sceneNumber: string; heading: string }>;
    }>;
    beats: Array<{
      id: string;
      title: string;
      description: string;
      storyFunction: string;
      conflict: string;
      scene: { id: string; sceneNumber: string; heading: string } | null;
    }>;
    timelineEvents: Array<{
      id: string;
      title: string;
      storyDateLabel: string;
      chronologyOrder: number;
      narrativeOrder: number;
      scene: { id: string; sceneNumber: string; heading: string } | null;
    }>;
    notesRel: Array<{
      id: string;
      title: string;
      content: string;
    }>;
  };
  seasons: Array<{ id: string; seasonNumber: number; title: string }>;
  projectCharacters: Array<{ id: string; name: string; role: string }>;
}

export function EpisodeWorkspaceClient({
  user,
  workspace,
  projectId,
  episodeId,
}: {
  user: AppShellUser;
  workspace: AppShellWorkspace;
  projectId: string;
  episodeId: string;
}) {
  const { dict } = useI18n();
  const [data, setData] = useState<EpisodePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [tab, setTab] = useState<"dossier" | "beats" | "timeline" | "notes">(
    "dossier"
  );

  // Editable Episode Dossier
  const [seasonId, setSeasonId] = useState("");
  const [episodeNumber, setEpisodeNumber] = useState(1);
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState("idea");
  const [storyArc, setStoryArc] = useState("");
  const [logline, setLogline] = useState("");
  const [synopsis, setSynopsis] = useState("");
  const [mainConflict, setMainConflict] = useState("");
  const [notes, setNotes] = useState("");
  const [characterFocus, setCharacterFocus] = useState<string[]>([]);

  // Quick Beat / Event / Note creation
  const [beatTitle, setBeatTitle] = useState("");
  const [beatConflict, setBeatConflict] = useState("");
  const [beatSceneId, setBeatSceneId] = useState("");

  const [evTitle, setEvTitle] = useState("");
  const [evDate, setEvDate] = useState("");
  const [evChron, setEvChron] = useState(1);
  const [evNarr, setEvNarr] = useState(1);

  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");

  const loadEpisode = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/projects/${projectId}/episodes/${episodeId}`
      );
      if (res.ok) {
        const json: EpisodePayload = await res.json();
        setData(json);
        const ep = json.episode;
        setSeasonId(ep.seasonId);
        setEpisodeNumber(ep.episodeNumber);
        setTitle(ep.title);
        setStatus(ep.status);
        setStoryArc(ep.storyArc);
        setLogline(ep.logline);
        setSynopsis(ep.synopsis);
        setMainConflict(ep.mainConflict);
        setNotes(ep.notes);
        setCharacterFocus(ep.characterFocus || []);
        setEvChron(ep.timelineEvents.length + 1);
        setEvNarr(ep.timelineEvents.length + 1);
      }
    } finally {
      setLoading(false);
    }
  }, [projectId, episodeId]);

  useEffect(() => {
    loadEpisode();
  }, [loadEpisode]);

  async function handleSaveEpisode(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(
        `/api/projects/${projectId}/episodes/${episodeId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            seasonId,
            episodeNumber: Number(episodeNumber),
            title: title.trim(),
            status,
            storyArc: storyArc.trim(),
            logline: logline.trim(),
            synopsis: synopsis.trim(),
            mainConflict: mainConflict.trim(),
            notes: notes.trim(),
            characterFocus,
          }),
        }
      );
      if (res.ok) await loadEpisode();
    } finally {
      setSaving(false);
    }
  }

  async function handleAddBeat(e: React.FormEvent) {
    e.preventDefault();
    if (!beatTitle.trim()) return;
    const res = await fetch(`/api/projects/${projectId}/beats`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: beatTitle.trim(),
        conflict: beatConflict.trim(),
        sceneId: beatSceneId || null,
        episodeId,
      }),
    });
    if (res.ok) {
      setBeatTitle("");
      setBeatConflict("");
      setBeatSceneId("");
      await loadEpisode();
    }
  }

  async function handleAddEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!evTitle.trim()) return;
    const res = await fetch(`/api/projects/${projectId}/timeline`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: evTitle.trim(),
        storyDateLabel: evDate.trim(),
        chronologyOrder: Number(evChron),
        narrativeOrder: Number(evNarr),
        episodeId,
      }),
    });
    if (res.ok) {
      setEvTitle("");
      setEvDate("");
      await loadEpisode();
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteTitle.trim()) return;
    const res = await fetch(`/api/projects/${projectId}/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: noteTitle.trim(),
        content: noteContent,
        episodeId,
      }),
    });
    if (res.ok) {
      setNoteTitle("");
      setNoteContent("");
      await loadEpisode();
    }
  }

  if (loading || !data) {
    return (
      <AppShell user={user} workspace={workspace} pageTitle={dict.common.loading}>
        <div className="text-sm text-[var(--text-muted)]">
          {dict.common.loading}
        </div>
      </AppShell>
    );
  }

  const primarySp = data.episode.screenplays[0] ?? null;
  const epScenes = primarySp?.scenes ?? [];

  return (
    <AppShell
      user={user}
      workspace={workspace}
      pageTitle={`${data.episode.season.title} · Ep ${data.episode.episodeNumber}: ${data.episode.title}`}
      pageSubtitle={data.episode.project.title}
      headerActions={
        <div className="flex items-center gap-2">
          {primarySp && (
            <Link href={`/projects/${projectId}/screenplay/${primarySp.id}`}>
              <Button size="sm" variant="primary">
                <Film className="h-3.5 w-3.5" />
                {dict.series.openEpisodeScreenplay}
              </Button>
            </Link>
          )}
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setExportOpen(true)}
          >
            <Download className="h-3.5 w-3.5" />
            {dict.common.download}
          </Button>
          <Link href={`/projects/${projectId}/series`}>
            <Button size="sm" variant="ghost">
              <ArrowLeft className="h-3.5 w-3.5" />
              {dict.common.back}
            </Button>
          </Link>
        </div>
      }
    >
      {/* Tabs */}
      <div className="mb-6 flex flex-wrap gap-1 border-b border-[var(--border-subtle)]">
        {(
          [
            ["dossier", dict.series.episodeTabs.dossier],
            [
              "beats",
              `${dict.series.episodeTabs.beats} (${data.episode.beats.length})`,
            ],
            [
              "timeline",
              `${dict.series.episodeTabs.timeline} (${data.episode.timelineEvents.length})`,
            ],
            [
              "notes",
              `${dict.series.episodeTabs.notes} (${data.episode.notesRel.length})`,
            ],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`border-b-2 px-4 py-2 text-xs sm:text-sm font-medium cursor-pointer ${
              tab === k
                ? "border-[var(--accent-primary)] text-[var(--text-primary)]"
                : "border-transparent text-[var(--text-secondary)]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "dossier" && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveEpisode}
            className="space-y-4 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
          >
            <div className="grid gap-4 sm:grid-cols-4">
              <Select
                label={dict.series.moveToSeason}
                value={seasonId}
                onChange={(e) => setSeasonId(e.target.value)}
              >
                {data.seasons.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </Select>
              <Input
                label={dict.series.episodeNumber}
                type="number"
                min={1}
                value={episodeNumber}
                onChange={(e) => setEpisodeNumber(Number(e.target.value))}
              />
              <Select
                label={dict.series.episodeStatus}
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                {PROJECT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {dict.projects.statuses[s]}
                  </option>
                ))}
              </Select>
              <Input
                label={dict.series.storyArc}
                value={storyArc}
                onChange={(e) => setStoryArc(e.target.value)}
              />
            </div>

            <Input
              label={dict.series.episodeTitle}
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />

            <Textarea
              label={dict.series.episodeLogline}
              rows={2}
              value={logline}
              onChange={(e) => setLogline(e.target.value)}
            />

            <Textarea
              label={dict.series.mainConflict}
              rows={2}
              value={mainConflict}
              onChange={(e) => setMainConflict(e.target.value)}
            />

            <Textarea
              label={dict.series.episodeSynopsis}
              rows={4}
              value={synopsis}
              onChange={(e) => setSynopsis(e.target.value)}
            />

            {data.projectCharacters.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-[var(--text-secondary)]">
                  {dict.series.characterFocus}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {data.projectCharacters.map((c) => {
                    const active = characterFocus.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() =>
                          setCharacterFocus((prev) =>
                            active
                              ? prev.filter((x) => x !== c.id)
                              : [...prev, c.id]
                          )
                        }
                        className={`rounded border px-2.5 py-1 text-xs cursor-pointer ${
                          active
                            ? "border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)] font-medium"
                            : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                        }`}
                      >
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <Textarea
              label={dict.series.episodeNotes}
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />

            <div className="flex justify-end">
              <Button type="submit" variant="primary" disabled={saving}>
                <Save className="h-3.5 w-3.5" />
                {saving ? dict.common.saving : dict.series.saveEpisode}
              </Button>
            </div>
          </form>

          {primarySp && (
            <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">{primarySp.title}</h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    {primarySp.pageCount} {dict.dashboard.pagesCount} ·{" "}
                    {primarySp.wordCount} {dict.dashboard.wordsCount} ·{" "}
                    {primarySp.sceneCount} {dict.dashboard.scenesCount}
                  </p>
                </div>
                <Link
                  href={`/projects/${projectId}/screenplay/${primarySp.id}`}
                >
                  <Button size="sm" variant="primary">
                    {dict.editor.openEditor}
                  </Button>
                </Link>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {primarySp.versions.map((v) => (
                  <Badge key={v.id} tone={v.isCurrent ? "saved" : "neutral"}>
                    v{v.versionNumber} · {v.label}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "beats" && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddBeat}
            className="grid gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:grid-cols-12"
          >
            <div className="sm:col-span-4">
              <Input
                label={dict.story.beats.beatTitle}
                required
                value={beatTitle}
                onChange={(e) => setBeatTitle(e.target.value)}
              />
            </div>
            <div className="sm:col-span-4">
              <Input
                label={dict.story.beats.conflict}
                value={beatConflict}
                onChange={(e) => setBeatConflict(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <Select
                label={dict.story.beats.relatedScene}
                value={beatSceneId}
                onChange={(e) => setBeatSceneId(e.target.value)}
              >
                <option value="">{dict.common.none}</option>
                {epScenes.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    #{sc.sceneNumber}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex items-end sm:col-span-2">
              <Button type="submit" variant="primary" className="w-full">
                <Plus className="h-3.5 w-3.5" />
                {dict.common.create}
              </Button>
            </div>
          </form>

          <div className="space-y-2">
            {data.episode.beats.map((b, i) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-xs"
              >
                <div>
                  <span className="font-semibold">
                    #{i + 1} · {b.title}
                  </span>
                  {b.conflict && (
                    <span className="ml-2 text-[var(--text-secondary)]">
                      {b.conflict}
                    </span>
                  )}
                  {b.scene && (
                    <Badge tone="accent" className="ml-2">
                      Scene #{b.scene.sceneNumber}
                    </Badge>
                  )}
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`/api/projects/${projectId}/beats/${b.id}`, {
                      method: "DELETE",
                    });
                    await loadEpisode();
                  }}
                  className="rounded p-1 text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "timeline" && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddEvent}
            className="grid gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:grid-cols-12"
          >
            <div className="sm:col-span-4">
              <Input
                label={dict.story.timeline.eventTitle}
                required
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
              />
            </div>
            <div className="sm:col-span-3">
              <Input
                label={dict.story.timeline.storyDateLabel}
                value={evDate}
                onChange={(e) => setEvDate(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <Input
                label={dict.story.timeline.chronologyOrder}
                type="number"
                value={evChron}
                onChange={(e) => setEvChron(Number(e.target.value))}
              />
            </div>
            <div className="sm:col-span-2">
              <Input
                label={dict.story.timeline.narrativeOrder}
                type="number"
                value={evNarr}
                onChange={(e) => setEvNarr(Number(e.target.value))}
              />
            </div>
            <div className="flex items-end sm:col-span-1">
              <Button type="submit" variant="primary" className="w-full">
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </div>
          </form>

          <div className="space-y-2">
            {data.episode.timelineEvents.map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-xs"
              >
                <div>
                  <span className="font-semibold">{ev.title}</span>
                  {ev.storyDateLabel && (
                    <Badge className="ml-2">{ev.storyDateLabel}</Badge>
                  )}
                  <span className="ml-2 text-[var(--text-muted)]">
                    Chron: {ev.chronologyOrder} / Narr: {ev.narrativeOrder}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(
                      `/api/projects/${projectId}/timeline/${ev.id}`,
                      { method: "DELETE" }
                    );
                    await loadEpisode();
                  }}
                  className="rounded p-1 text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "notes" && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddNote}
            className="space-y-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
          >
            <Input
              label={dict.story.notes.noteTitle}
              required
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
            />
            <Textarea
              label={dict.story.notes.content}
              rows={3}
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
            />
            <div className="flex justify-end">
              <Button type="submit" variant="primary" size="sm">
                <Plus className="h-3.5 w-3.5" />
                {dict.story.notes.addNote}
              </Button>
            </div>
          </form>

          <div className="space-y-2">
            {data.episode.notesRel.map((n) => (
              <div
                key={n.id}
                className="flex items-start justify-between gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-xs"
              >
                <div>
                  <div className="font-semibold">{n.title}</div>
                  {n.content && (
                    <p className="mt-1 whitespace-pre-wrap text-[var(--text-secondary)]">
                      {n.content}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`/api/projects/${projectId}/notes/${n.id}`, {
                      method: "DELETE",
                    });
                    await loadEpisode();
                  }}
                  className="rounded p-1 text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
      <ExportModal
        open={exportOpen}
        projectId={projectId}
        screenplayId={primarySp?.id}
        episodeId={episodeId}
        defaultScope="episode"
        onClose={() => setExportOpen(false)}
      />
    </AppShell>
  );
}
