import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Clapperboard,
  Plus,
  Trash2,
} from "lucide-react";
import type {
  EpisodeSummaryDto,
  SeriesHubDto,
} from "@shared/contracts/series.contract";
import { desktopApi } from "@renderer/api/client";
import { AppShell } from "@renderer/components/layout/AppShell";
import { ContinuityPanel } from "@renderer/components/story/ContinuityPanel";
import { Badge } from "@renderer/components/ui/Badge";
import { Button } from "@renderer/components/ui/Button";
import { TextInput } from "@renderer/components/ui/FormFields";
import { useI18n } from "@renderer/providers/I18nProvider";

export function SeriesHubPage() {
  const { id: projectId } = useParams<{ id: string }>();
  const { dict, locale } = useI18n();
  const isVi = locale === "vi";

  const [hub, setHub] = useState<SeriesHubDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [seriesTab, setSeriesTab] = useState<"episodes" | "continuity">(
    "episodes"
  );
  const [seasonTitle, setSeasonTitle] = useState("");
  const [epTitleBySeason, setEpTitleBySeason] = useState<Record<string, string>>(
    {}
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadHub = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    try {
      const data = await desktopApi.series.getHub(projectId);
      setHub(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void loadHub();
  }, [loadHub]);

  async function handleAddSeason(e: React.FormEvent) {
    e.preventDefault();
    if (!projectId || !seasonTitle.trim()) return;
    setBusy(true);
    try {
      await desktopApi.series.createSeason({
        projectId,
        title: seasonTitle.trim(),
      });
      setSeasonTitle("");
      await loadHub();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleAddEpisode(seasonId: string) {
    if (!projectId) return;
    const epTitle = (epTitleBySeason[seasonId] ?? "").trim();
    if (!epTitle) return;
    setBusy(true);
    try {
      await desktopApi.series.createEpisode({
        projectId,
        seasonId,
        title: epTitle,
      });
      setEpTitleBySeason((prev) => ({ ...prev, [seasonId]: "" }));
      await loadHub();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleMoveEpisode(
    seasonId: string,
    episodes: EpisodeSummaryDto[],
    index: number,
    delta: -1 | 1
  ) {
    if (!projectId) return;
    const target = index + delta;
    if (target < 0 || target >= episodes.length) return;
    const copy = [...episodes];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    setBusy(true);
    try {
      await desktopApi.series.reorderEpisodes({
        projectId,
        seasonId,
        orderedEpisodeIds: copy.map((e) => e.id),
        renumber: true,
      });
      await loadHub();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  if (loading || !hub) {
    return (
      <AppShell pageTitle={dict.series.hubTitle}>
        <div className="p-8 text-sm text-[var(--text-muted)]">
          {error ?? dict.common.loading}
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      pageTitle={`${hub.project.title} — ${dict.series.hubTitle}`}
      pageSubtitle={dict.series.hubSubtitle}
      headerActions={
        <Link to={`/projects/${hub.project.id}`}>
          <Button size="sm" variant="secondary">
            <ArrowLeft className="h-3.5 w-3.5" />
            {dict.common.back}
          </Button>
        </Link>
      }
    >
      <div className="space-y-6">
        {error && (
          <div
            className="rounded-lg border p-3 text-sm"
            style={{
              borderColor: "var(--status-danger)",
              backgroundColor: "var(--status-danger-bg)",
              color: "var(--status-danger)",
            }}
          >
            {error}
          </div>
        )}

        <div className="flex gap-2 border-b border-[var(--border-subtle)] pb-2">
          <button
            type="button"
            onClick={() => setSeriesTab("episodes")}
            className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium ${
              seriesTab === "episodes"
                ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
            }`}
          >
            {dict.series.episodesBoardTab}
          </button>
          <button
            type="button"
            onClick={() => setSeriesTab("continuity")}
            className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium ${
              seriesTab === "continuity"
                ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
            }`}
          >
            {dict.series.continuityTab}
          </button>
        </div>

        {seriesTab === "continuity" ? (
          <ContinuityPanel projectId={hub.project.id} />
        ) : (
          <>
            <form
              onSubmit={(e) => void handleAddSeason(e)}
          className="flex flex-wrap gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
        >
          <div className="min-w-[220px] flex-1">
            <TextInput
              value={seasonTitle}
              onChange={(e) => setSeasonTitle(e.target.value)}
              placeholder={isVi ? "Tên mùa mới (vd: Mùa 2)..." : "New season title..."}
            />
          </div>
          <Button type="submit" size="sm" disabled={busy || !seasonTitle.trim()}>
            <Plus className="h-3.5 w-3.5" />
            {dict.series.addSeason}
          </Button>
        </form>

        {hub.seasons.map((season) => (
          <section
            key={season.id}
            className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <Badge tone="accent">
                  {dict.projects.detail.seasonLabel} {season.seasonNumber}
                </Badge>
                <h2 className="mt-1 text-base font-semibold text-[var(--text-primary)]">
                  {season.title}
                </h2>
              </div>
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() =>
                  void desktopApi.series
                    .deleteSeason(hub.project.id, season.id)
                    .then(loadHub)
                }
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>

            <div className="flex gap-2">
              <div className="flex-1">
                <TextInput
                  value={epTitleBySeason[season.id] ?? ""}
                  onChange={(e) =>
                    setEpTitleBySeason((prev) => ({
                      ...prev,
                      [season.id]: e.target.value,
                    }))
                  }
                  placeholder={isVi ? "Tên tập mới..." : "New episode title..."}
                />
              </div>
              <Button
                size="sm"
                disabled={busy || !(epTitleBySeason[season.id] ?? "").trim()}
                onClick={() => void handleAddEpisode(season.id)}
              >
                <Plus className="h-3.5 w-3.5" />
                {dict.series.addEpisode}
              </Button>
            </div>

            {season.episodes.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                {dict.series.noEpisodesYet}
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                {season.episodes.map((ep, idx) => (
                  <div
                    key={ep.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge tone="neutral">Ep {ep.episodeNumber}</Badge>
                        <span className="text-sm font-semibold">{ep.title}</span>
                        <Badge tone="accent">{ep.status}</Badge>
                      </div>
                      {ep.logline && (
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">
                          {ep.logline}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {ep.primaryScreenplay && (
                        <Link
                          to={`/projects/${hub.project.id}/screenplay/${ep.primaryScreenplay.id}`}
                        >
                          <Button size="sm" variant="secondary">
                            <Clapperboard className="h-3.5 w-3.5" />
                            {dict.series.openEpisodeScreenplay}
                          </Button>
                        </Link>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={idx === 0 || busy}
                        onClick={() =>
                          void handleMoveEpisode(
                            season.id,
                            season.episodes,
                            idx,
                            -1
                          )
                        }
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={idx === season.episodes.length - 1 || busy}
                        onClick={() =>
                          void handleMoveEpisode(
                            season.id,
                            season.episodes,
                            idx,
                            1
                          )
                        }
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() =>
                          void desktopApi.series
                            .deleteEpisode(hub.project.id, ep.id)
                            .then(loadHub)
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        ))}
          </>
        )}
      </div>
    </AppShell>
  );
}
