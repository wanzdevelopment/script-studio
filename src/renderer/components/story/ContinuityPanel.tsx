import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  UserPlus,
} from "lucide-react";
import type {
  ContinuityHubDto,
  ContinuityWarningDto,
} from "@shared/contracts/character-continuity.contract";
import {
  CONTINUITY_CATEGORIES,
  CONTINUITY_SEVERITIES,
  CONTINUITY_STATUSES,
  type ContinuityCategory,
  type ContinuitySeverity,
  type ContinuityStatus,
} from "@shared/domain/story-templates";
import { desktopApi } from "@renderer/api/client";
import { Badge } from "@renderer/components/ui/Badge";
import { Button } from "@renderer/components/ui/Button";
import { Input, Select, Textarea } from "@renderer/components/ui/FormFields";
import { useI18n } from "@renderer/providers/I18nProvider";

export function ContinuityPanel({ projectId }: { projectId: string }) {
  const { dict } = useI18n();
  const [hub, setHub] = useState<ContinuityHubDto | null>(null);
  const [warnings, setWarnings] = useState<ContinuityWarningDto[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [filterStatus, setFilterStatus] = useState<string>("");
  const [filterCategory, setFilterCategory] = useState<string>("");
  const [filterCharacterId, setFilterCharacterId] = useState<string>("");

  // Create form
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [category, setCategory] = useState<ContinuityCategory>("prop");
  const [severity, setSeverity] = useState<ContinuitySeverity>("medium");
  const [sceneId, setSceneId] = useState("");
  const [characterId, setCharacterId] = useState("");
  const [episodeId, setEpisodeId] = useState("");

  const loadHub = useCallback(async () => {
    setLoading(true);
    try {
      const data = await desktopApi.continuity.list({
        projectId,
        ...(filterStatus ? { status: filterStatus as ContinuityStatus } : {}),
        ...(filterCategory
          ? { category: filterCategory as ContinuityCategory }
          : {}),
        ...(filterCharacterId ? { characterId: filterCharacterId } : {}),
      });
      setHub(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [projectId, filterStatus, filterCategory, filterCharacterId]);

  useEffect(() => {
    void loadHub();
  }, [loadHub]);

  async function handleCreateEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      await desktopApi.continuity.create({
        projectId,
        title: title.trim(),
        details: details.trim(),
        category,
        severity,
        sceneId: sceneId || null,
        characterId: characterId || null,
        episodeId: episodeId || null,
      });
      setTitle("");
      setDetails("");
      await loadHub();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleResolve(
    entryId: string,
    currentStatus: ContinuityStatus
  ) {
    setBusy(true);
    try {
      await desktopApi.continuity.update({
        projectId,
        id: entryId,
        status: currentStatus === "resolved" ? "open" : "resolved",
      });
      await loadHub();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleRunChecker() {
    setBusy(true);
    try {
      const list = await desktopApi.continuity.checkWarnings(projectId);
      setWarnings(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleQuickRegisterSpeaker(name: string) {
    setBusy(true);
    try {
      await desktopApi.characters.create({
        projectId,
        name,
        role: "supporting",
      });
      await Promise.all([loadHub(), handleRunChecker()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  if (loading || !hub) {
    return (
      <div className="p-4 text-sm text-[var(--text-muted)]">
        {dict.common.loading}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div
          className="rounded-lg border px-4 py-2 text-xs"
          style={{
            borderColor: "var(--status-danger)",
            backgroundColor: "var(--status-danger-bg)",
            color: "var(--status-danger)",
          }}
        >
          {error}
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
          <div className="text-lg font-bold text-[var(--text-primary)]">
            {hub.summary.open}
          </div>
          <div className="text-xs text-[var(--text-muted)]">
            {dict.continuity.statuses.open}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
          <div className="text-lg font-bold text-[var(--text-primary)]">
            {hub.summary.inReview}
          </div>
          <div className="text-xs text-[var(--text-muted)]">
            {dict.continuity.statuses.in_review}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
          <div className="text-lg font-bold text-[var(--status-saved)]">
            {hub.summary.resolved}
          </div>
          <div className="text-xs text-[var(--text-muted)]">
            {dict.continuity.statuses.resolved}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
          <div className="text-lg font-bold text-[var(--status-danger)]">
            {hub.summary.highOrCriticalOpen}
          </div>
          <div className="text-xs text-[var(--text-muted)]">
            {dict.continuity.severities.high} /{" "}
            {dict.continuity.severities.critical}
          </div>
        </div>
      </div>

      {/* Deterministic Continuity Checker */}
      <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <ShieldCheck className="h-4 w-4 text-[var(--accent-primary)]" />
              <span>{dict.continuity.checkerTitle}</span>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {dict.continuity.checkerDesc}
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => void handleRunChecker()}
          >
            {dict.continuity.runCheck}
          </Button>
        </div>

        {warnings !== null && (
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
            {warnings.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-[var(--status-saved)]">
                <CheckCircle2 className="h-4 w-4" />
                <span>{dict.continuity.noWarnings}</span>
              </div>
            ) : (
              warnings.map((w, idx) => (
                <div
                  key={`${w.code}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--status-warning)]" />
                    <div>
                      <div className="font-semibold text-[var(--text-primary)]">
                        {w.title}{" "}
                        <Badge
                          tone={
                            w.severity === "high" || w.severity === "critical"
                              ? "danger"
                              : w.severity === "medium"
                                ? "warning"
                                : "neutral"
                          }
                        >
                          {w.code === "UNREGISTERED_SPEAKER"
                            ? dict.continuity.unregisteredCueWarning
                            : w.code === "TIMELINE_ORDER_SHIFT"
                              ? dict.continuity.timelineMismatchWarning
                              : dict.continuity.highSeverityOpenWarning}
                        </Badge>
                      </div>
                      <div className="mt-0.5 text-[var(--text-secondary)]">
                        {w.description}
                      </div>
                    </div>
                  </div>
                  {w.code === "UNREGISTERED_SPEAKER" && w.characterName && (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() =>
                        void handleQuickRegisterSpeaker(w.characterName!)
                      }
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      {dict.continuity.registerCharacterAction}
                    </Button>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Create New Entry Form */}
      <form
        onSubmit={(e) => void handleCreateEntry(e)}
        className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
      >
        <div className="text-sm font-semibold text-[var(--text-primary)]">
          {dict.continuity.newEntry}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Input
            label={dict.continuity.titleLabel}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          <Select
            label={dict.continuity.categoryLabel}
            value={category}
            onChange={(e) => setCategory(e.target.value as ContinuityCategory)}
          >
            {CONTINUITY_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {dict.continuity.categories[c]}
              </option>
            ))}
          </Select>
          <Select
            label={dict.continuity.severityLabel}
            value={severity}
            onChange={(e) => setSeverity(e.target.value as ContinuitySeverity)}
          >
            {CONTINUITY_SEVERITIES.map((s) => (
              <option key={s} value={s}>
                {dict.continuity.severities[s]}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Select
            label={dict.continuity.linkedCharacter}
            value={characterId}
            onChange={(e) => setCharacterId(e.target.value)}
          >
            <option value="">--</option>
            {hub.lookups.characters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Select
            label={dict.continuity.linkedScene}
            value={sceneId}
            onChange={(e) => setSceneId(e.target.value)}
          >
            <option value="">--</option>
            {hub.lookups.scenes.map((sc) => (
              <option key={sc.id} value={sc.id}>
                #{sc.sceneNumber} · {sc.heading}
              </option>
            ))}
          </Select>
          <Select
            label={dict.continuity.linkedEpisode}
            value={episodeId}
            onChange={(e) => setEpisodeId(e.target.value)}
          >
            <option value="">--</option>
            {hub.lookups.episodes.map((ep) => (
              <option key={ep.id} value={ep.id}>
                Ep {ep.episodeNumber}: {ep.title}
              </option>
            ))}
          </Select>
        </div>

        <Textarea
          label={dict.continuity.detailsLabel}
          rows={2}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
        />

        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={busy || !title.trim()}>
            <Plus className="h-3.5 w-3.5" />
            {dict.common.create}
          </Button>
        </div>
      </form>

      {/* Filter & Entries List */}
      <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-semibold text-[var(--text-primary)]">
            {dict.continuity.title} ({hub.entries.length})
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="h-8 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-xs"
            >
              <option value="">
                {dict.continuity.statusLabel}: {dict.common.all}
              </option>
              {CONTINUITY_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {dict.continuity.statuses[s]}
                </option>
              ))}
            </select>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="h-8 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-xs"
            >
              <option value="">
                {dict.continuity.categoryLabel}: {dict.common.all}
              </option>
              {CONTINUITY_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {dict.continuity.categories[c]}
                </option>
              ))}
            </select>
            <select
              value={filterCharacterId}
              onChange={(e) => setFilterCharacterId(e.target.value)}
              className="h-8 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-xs"
            >
              <option value="">
                {dict.continuity.linkedCharacter}: {dict.common.all}
              </option>
              {hub.lookups.characters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {hub.entries.length === 0 ? (
          <p className="p-4 text-center text-xs text-[var(--text-muted)]">
            {dict.continuity.emptyDesc}
          </p>
        ) : (
          <div className="space-y-2">
            {hub.entries.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone="neutral">
                      {dict.continuity.categories[entry.category]}
                    </Badge>
                    <Badge
                      tone={
                        entry.status === "resolved"
                          ? "saved"
                          : entry.status === "in_review"
                            ? "accent"
                            : "warning"
                      }
                    >
                      {dict.continuity.statuses[entry.status]}
                    </Badge>
                    <Badge
                      tone={
                        entry.severity === "critical" ||
                        entry.severity === "high"
                          ? "danger"
                          : "neutral"
                      }
                    >
                      {dict.continuity.severities[entry.severity]}
                    </Badge>
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      {entry.title}
                    </span>
                  </div>
                  {entry.details && (
                    <p className="text-xs text-[var(--text-secondary)]">
                      {entry.details}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2 text-[11px] text-[var(--text-muted)]">
                    {entry.characterName && <span>• {entry.characterName}</span>}
                    {entry.sceneHeading && (
                      <span>
                        • #{entry.sceneNumber} {entry.sceneHeading}
                      </span>
                    )}
                    {entry.episodeTitle && (
                      <span>
                        • Ep {entry.episodeNumber}: {entry.episodeTitle}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() =>
                      void handleToggleResolve(entry.id, entry.status)
                    }
                  >
                    {entry.status === "resolved" ? (
                      <>
                        <RotateCcw className="h-3.5 w-3.5" />
                        {dict.continuity.reopen}
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {dict.continuity.markResolved}
                      </>
                    )}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      void desktopApi.continuity
                        .delete(projectId, entry.id)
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
      </div>

      {/* Character x Episode/Scene Continuity Matrix */}
      <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div>
          <div className="text-sm font-semibold text-[var(--text-primary)]">
            {dict.continuity.matrixTitle}
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            {dict.continuity.matrixSubtitle}
          </p>
        </div>
        {hub.matrixRows.length === 0 || hub.matrixColumns.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            {dict.continuity.noMatrixData}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]">
                  <th className="px-3 py-2 text-left font-semibold">
                    {dict.story.characters.name}
                  </th>
                  {hub.matrixColumns.map((col) => (
                    <th
                      key={col.refId}
                      className="px-2.5 py-2 text-center font-mono font-semibold"
                    >
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {hub.matrixRows.map((row) => (
                  <tr
                    key={row.characterId}
                    className="border-b border-[var(--border-subtle)]/60"
                  >
                    <td className="px-3 py-2 font-medium text-[var(--text-primary)]">
                      {row.characterName}
                    </td>
                    {row.cells.map((cell) => (
                      <td key={cell.refId} className="px-2 py-2 text-center">
                        {cell.sceneCount > 0 || cell.openIssueCount > 0 ? (
                          <span
                            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              cell.openIssueCount > 0
                                ? "bg-[var(--status-danger-bg)] text-[var(--status-danger)]"
                                : "bg-[var(--accent-soft)] text-[var(--accent-primary)]"
                            }`}
                          >
                            {cell.sceneCount > 0 ? `${cell.sceneCount}✓` : ""}
                            {cell.openIssueCount > 0
                              ? ` !${cell.openIssueCount}`
                              : ""}
                          </span>
                        ) : (
                          <span className="text-[var(--text-muted)]/40">·</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
