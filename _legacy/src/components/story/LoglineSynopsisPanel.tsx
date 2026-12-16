"use client";

import React, { useCallback, useEffect, useState } from "react";
import { GitCompare, History, RotateCcw, Save } from "lucide-react";
import { useI18n } from "@/components/providers/I18nProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { formatDateTime } from "@/lib/format";
import { SYNOPSIS_SLOTS, type SynopsisSlot } from "@/lib/story/templates";

interface SlotVersion {
  id: string;
  versionNumber: number;
  label: string;
  content: string;
  createdAt: string;
}

interface SlotData {
  slot: SynopsisSlot;
  document: {
    id: string;
    content: string;
    currentRevision: number;
    updatedAt: string;
    versions: SlotVersion[];
  };
}

export function LoglineSynopsisPanel({ projectId }: { projectId: string }) {
  const { dict, locale } = useI18n();
  const [slots, setSlots] = useState<SlotData[]>([]);
  const [activeSlot, setActiveSlot] = useState<SynopsisSlot>("logline");
  const [draftContent, setDraftContent] = useState("");
  const [versionLabel, setVersionLabel] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [compareOpen, setCompareOpen] = useState(false);
  const [verA, setVerA] = useState("");
  const [verB, setVerB] = useState("");

  const loadSlots = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/logline-synopsis`);
      if (res.ok) {
        const data = await res.json();
        setSlots(data.slots || []);
      }
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadSlots();
  }, [loadSlots]);

  const currentSlotObj = slots.find((s) => s.slot === activeSlot);

  useEffect(() => {
    if (currentSlotObj) {
      setDraftContent(currentSlotObj.document.content);
    }
  }, [activeSlot, currentSlotObj]);

  async function saveSlot(createVersion: boolean) {
    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/logline-synopsis`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slot: activeSlot,
          content: draftContent,
          createVersion,
          versionLabel: versionLabel.trim() || undefined,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setSlots(data.slots || []);
        if (createVersion) setVersionLabel("");
      }
    } finally {
      setSaving(false);
    }
  }

  async function restoreVersion(versionId: string) {
    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/logline-synopsis`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slot: activeSlot,
          restoreVersionId: versionId,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setSlots(data.slots || []);
      }
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="text-sm text-[var(--text-muted)]">{dict.common.loading}</div>
    );
  }

  const versions = currentSlotObj?.document.versions ?? [];

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Left slot selector */}
      <div className="space-y-1.5 lg:col-span-3">
        {SYNOPSIS_SLOTS.map((slot) => {
          const obj = slots.find((s) => s.slot === slot);
          const active = slot === activeSlot;
          return (
            <button
              key={slot}
              type="button"
              onClick={() => setActiveSlot(slot)}
              className={`flex w-full items-center justify-between rounded-md border px-3 py-2.5 text-left text-xs transition-colors cursor-pointer ${
                active
                  ? "border-[var(--accent-primary)] bg-[var(--accent-soft)]/60 font-semibold text-[var(--text-primary)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
              }`}
            >
              <span className="truncate">{dict.story.synopsis.slots[slot]}</span>
              <Badge>v{obj?.document.currentRevision ?? 1}</Badge>
            </button>
          );
        })}
      </div>

      {/* Center Editor */}
      <div className="space-y-4 lg:col-span-6">
        <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              {dict.story.synopsis.slots[activeSlot]}
            </h2>
            <Badge tone="accent">
              v{currentSlotObj?.document.currentRevision ?? 1}
            </Badge>
          </div>
          {activeSlot === "logline" && (
            <p className="mb-3 text-xs text-[var(--text-muted)]">
              {dict.story.synopsis.loglineSyncHint}
            </p>
          )}
          <textarea
            value={draftContent}
            onChange={(e) => setDraftContent(e.target.value)}
            rows={activeSlot === "logline" || activeSlot === "one_sentence_premise" ? 5 : 14}
            className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-sm leading-relaxed text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-1 items-center gap-2 min-w-52">
              <input
                type="text"
                value={versionLabel}
                onChange={(e) => setVersionLabel(e.target.value)}
                placeholder={dict.story.synopsis.versionLabelPlaceholder}
                className="h-8 flex-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs focus:border-[var(--accent-primary)] focus:outline-none"
              />
              <Button
                size="sm"
                variant="secondary"
                disabled={saving}
                onClick={() => saveSlot(true)}
              >
                <History className="h-3.5 w-3.5" />
                {dict.story.synopsis.saveNewVersion}
              </Button>
            </div>
            <Button
              size="sm"
              variant="primary"
              disabled={saving}
              onClick={() => saveSlot(false)}
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? dict.common.saving : dict.story.synopsis.saveDraft}
            </Button>
          </div>
        </div>
      </div>

      {/* Right Version History & Compare */}
      <div className="space-y-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 lg:col-span-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {dict.documents.versionHistory}
          </span>
          {versions.length >= 2 && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setVerA(versions[1]?.id || versions[0].id);
                setVerB(versions[0].id);
                setCompareOpen(true);
              }}
            >
              <GitCompare className="h-3.5 w-3.5" />
              {dict.story.synopsis.compareVersions}
            </Button>
          )}
        </div>

        <div className="max-h-96 space-y-2 overflow-y-auto">
          {versions.map((v) => (
            <div
              key={v.id}
              className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">
                  v{v.versionNumber} · {v.label}
                </span>
                {v.versionNumber !== currentSlotObj?.document.currentRevision && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => restoreVersion(v.id)}
                    className="inline-flex items-center gap-1 text-[11px] text-[var(--accent-primary)] hover:underline cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    {dict.story.synopsis.restoreVersion}
                  </button>
                )}
              </div>
              <div className="mt-1 text-[10px] text-[var(--text-muted)]">
                {formatDateTime(v.createdAt, locale)}
              </div>
              {v.content && (
                <p className="mt-1.5 line-clamp-2 text-[11px] text-[var(--text-secondary)]">
                  {v.content}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>

      <Modal
        open={compareOpen}
        title={dict.story.synopsis.compareTitle}
        onClose={() => setCompareOpen(false)}
        maxWidth="max-w-3xl"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Select
              label={dict.story.synopsis.versionA}
              value={verA}
              onChange={(e) => setVerA(e.target.value)}
            >
              {versions.map((v) => (
                <option key={v.id} value={v.id}>
                  v{v.versionNumber} · {v.label}
                </option>
              ))}
            </Select>
            <div className="min-h-40 whitespace-pre-wrap rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-xs leading-relaxed">
              {versions.find((v) => v.id === verA)?.content || "—"}
            </div>
          </div>
          <div className="space-y-2">
            <Select
              label={dict.story.synopsis.versionB}
              value={verB}
              onChange={(e) => setVerB(e.target.value)}
            >
              {versions.map((v) => (
                <option key={v.id} value={v.id}>
                  v{v.versionNumber} · {v.label}
                </option>
              ))}
            </Select>
            <div className="min-h-40 whitespace-pre-wrap rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-xs leading-relaxed">
              {versions.find((v) => v.id === verB)?.content || "—"}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
