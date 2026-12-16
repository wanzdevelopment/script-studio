"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useI18n } from "@/components/providers/I18nProvider";
import { Badge } from "@/components/ui/Badge";
import { Select } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import type { ScreenplayDiffResult } from "@/lib/screenplay/diff";
import type { ScreenplayVersionMeta } from "./RevisionsModal";

export function ScriptCompareModal({
  open,
  screenplayId,
  versions,
  initialBaseId,
  onClose,
}: {
  open: boolean;
  screenplayId: string;
  versions: ScreenplayVersionMeta[];
  initialBaseId?: string;
  onClose: () => void;
}) {
  const { dict } = useI18n();
  const [baseId, setBaseId] = useState(
    initialBaseId || versions[1]?.id || versions[0]?.id || "current"
  );
  const [targetId, setTargetId] = useState("current");
  const [changesOnly, setChangesOnly] = useState(false);
  const [loading, setLoading] = useState(false);
  const [diff, setDiff] = useState<ScreenplayDiffResult | null>(null);

  useEffect(() => {
    if (initialBaseId) {
      setBaseId(initialBaseId);
    } else if (versions.length > 0 && !baseId) {
      setBaseId(versions[1]?.id || versions[0]?.id || "current");
    }
  }, [initialBaseId, versions, baseId]);

  const loadDiff = useCallback(async () => {
    if (!open || !baseId) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/screenplays/${screenplayId}/compare?base=${encodeURIComponent(
          baseId
        )}&target=${encodeURIComponent(targetId)}`
      );
      if (res.ok) {
        const data = await res.json();
        setDiff(data.diff);
      }
    } finally {
      setLoading(false);
    }
  }, [open, screenplayId, baseId, targetId]);

  useEffect(() => {
    loadDiff();
  }, [loadDiff]);

  const visibleRows =
    diff?.elementDiffs.filter((r) => (changesOnly ? r.kind !== "equal" : true)) ??
    [];

  const hasAnyChange =
    diff &&
    (diff.summary.addedElements > 0 ||
      diff.summary.removedElements > 0 ||
      diff.summary.modifiedElements > 0 ||
      diff.summary.movedScenes > 0);

  return (
    <Modal
      open={open}
      title={dict.editor.compareModal.title}
      onClose={onClose}
      maxWidth="max-w-4xl"
    >
      <div className="space-y-4">
        {/* Selectors */}
        <div className="grid gap-3 sm:grid-cols-3">
          <Select
            label={dict.editor.compareModal.baseVersion}
            value={baseId}
            onChange={(e) => setBaseId(e.target.value)}
          >
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                v{v.versionNumber} · {v.label}
              </option>
            ))}
            <option value="current">{dict.editor.compareModal.currentLive}</option>
          </Select>

          <Select
            label={dict.editor.compareModal.targetVersion}
            value={targetId}
            onChange={(e) => setTargetId(e.target.value)}
          >
            <option value="current">{dict.editor.compareModal.currentLive}</option>
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                v{v.versionNumber} · {v.label}
              </option>
            ))}
          </Select>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => setChangesOnly((v) => !v)}
              className={`h-9 w-full rounded-md border px-3 text-xs font-medium cursor-pointer ${
                changesOnly
                  ? "border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
              }`}
            >
              {changesOnly
                ? dict.editor.compareModal.changesOnly
                : dict.editor.compareModal.showAll}
            </button>
          </div>
        </div>

        {/* Summary */}
        {diff && (
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="saved">
              +{diff.summary.addedElements} {dict.editor.compareModal.added}
            </Badge>
            <Badge tone="danger">
              -{diff.summary.removedElements} {dict.editor.compareModal.removed}
            </Badge>
            <Badge tone="warning">
              ~{diff.summary.modifiedElements}{" "}
              {dict.editor.compareModal.modified}
            </Badge>
            <Badge tone="accent">
              ↕{diff.summary.movedScenes} {dict.editor.compareModal.movedScenes}
            </Badge>
          </div>
        )}

        {/* Scene-Level Changes */}
        {diff &&
          diff.sceneDiffs.some((s) => s.status !== "unchanged") && (
            <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
              <div className="mb-2 text-xs font-semibold text-[var(--text-primary)]">
                {dict.editor.compareModal.sceneChangesTitle}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {diff.sceneDiffs
                  .filter((s) => s.status !== "unchanged")
                  .map((s, i) => (
                    <Badge
                      key={`${s.sceneKey}-${i}`}
                      tone={
                        s.status === "added"
                          ? "saved"
                          : s.status === "removed"
                            ? "danger"
                            : s.status === "moved"
                              ? "accent"
                              : "warning"
                      }
                    >
                      [{s.status.toUpperCase()}] {s.heading}
                      {s.status === "moved"
                        ? ` (#${s.baseIndex} → #${s.targetIndex})`
                        : ""}
                    </Badge>
                  ))}
              </div>
            </div>
          )}

        {/* Diff Body */}
        <div className="max-h-[55vh] overflow-y-auto rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-screenplay text-xs space-y-1.5">
          {loading ? (
            <div className="p-4 text-center text-[var(--text-muted)]">
              {dict.common.loading}
            </div>
          ) : !hasAnyChange && changesOnly ? (
            <div className="p-4 text-center text-[var(--text-muted)]">
              {dict.editor.compareModal.noDifferences}
            </div>
          ) : (
            visibleRows.map((row, idx) => {
              if (row.kind === "equal" && row.targetElement) {
                return (
                  <div
                    key={idx}
                    className="rounded px-2.5 py-1 text-[var(--text-secondary)]"
                  >
                    <span className="mr-2 text-[10px] uppercase text-[var(--text-muted)]">
                      [{row.targetElement.type}]
                    </span>
                    {row.targetElement.content}
                  </div>
                );
              }
              if (row.kind === "added" && row.targetElement) {
                return (
                  <div
                    key={idx}
                    className="rounded border-l-2 border-[var(--status-saved)] bg-[var(--status-saved-bg)] px-2.5 py-1 text-[var(--text-primary)]"
                  >
                    <span className="mr-2 font-bold text-[var(--status-saved)]">
                      + [{row.targetElement.type}]
                    </span>
                    {row.targetElement.content}
                  </div>
                );
              }
              if (row.kind === "removed" && row.baseElement) {
                return (
                  <div
                    key={idx}
                    className="rounded border-l-2 border-[var(--status-danger)] bg-[var(--status-danger-bg)] px-2.5 py-1 text-[var(--text-primary)] line-through"
                  >
                    <span className="mr-2 font-bold text-[var(--status-danger)]">
                      - [{row.baseElement.type}]
                    </span>
                    {row.baseElement.content}
                  </div>
                );
              }
              if (row.kind === "modified" && row.wordDiff) {
                return (
                  <div
                    key={idx}
                    className="rounded border-l-2 border-[var(--status-warning)] bg-[var(--status-warning-bg)] px-2.5 py-1 text-[var(--text-primary)]"
                  >
                    <span className="mr-2 font-bold text-[var(--status-warning)]">
                      ~ [{row.targetElement?.type}]
                    </span>
                    {row.wordDiff.map((tok, tIdx) => {
                      if (tok.kind === "added") {
                        return (
                          <span
                            key={tIdx}
                            className="bg-[var(--status-saved-bg)] font-semibold text-[var(--status-saved)]"
                          >
                            {tok.text}
                          </span>
                        );
                      }
                      if (tok.kind === "removed") {
                        return (
                          <span
                            key={tIdx}
                            className="bg-[var(--status-danger-bg)] text-[var(--status-danger)] line-through"
                          >
                            {tok.text}
                          </span>
                        );
                      }
                      return <span key={tIdx}>{tok.text}</span>;
                    })}
                  </div>
                );
              }
              return null;
            })
          )}
        </div>
      </div>
    </Modal>
  );
}
