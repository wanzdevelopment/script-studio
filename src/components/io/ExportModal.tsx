"use client";

import React, { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { useI18n } from "@/components/providers/I18nProvider";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";

type ExportScope =
  | "screenplay"
  | "episode"
  | "story_bible"
  | "characters"
  | "documents"
  | "project";
type ExportFormat = "pdf" | "fdx" | "fountain" | "docx" | "txt" | "zip";

export function ExportModal({
  open,
  projectId,
  screenplayId,
  episodeId,
  defaultScope = "screenplay",
  onClose,
}: {
  open: boolean;
  projectId: string;
  screenplayId?: string;
  episodeId?: string;
  defaultScope?: ExportScope;
  onClose: () => void;
}) {
  const { dict } = useI18n();
  const [scope, setScope] = useState<ExportScope>(defaultScope);
  const [format, setFormat] = useState<ExportFormat>(
    defaultScope === "project" ? "zip" : "pdf"
  );
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setScope(defaultScope);
      setFormat(defaultScope === "project" ? "zip" : "pdf");
      setError("");
    }
  }, [open, defaultScope]);

  function allowedFormatsForScope(s: ExportScope): ExportFormat[] {
    if (s === "project") return ["zip"];
    if (s === "screenplay" || s === "episode") {
      return ["pdf", "fdx", "fountain", "docx", "txt"];
    }
    return ["pdf", "docx", "txt"];
  }

  function handleScopeChange(nextScope: ExportScope) {
    setScope(nextScope);
    const allowed = allowedFormatsForScope(nextScope);
    if (!allowed.includes(format)) {
      setFormat(allowed[0]);
    }
  }

  async function handleExport(e: React.FormEvent) {
    e.preventDefault();
    setExporting(true);
    setError("");
    try {
      const res = await fetch("/api/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope,
          format,
          projectId,
          ...(screenplayId && (scope === "screenplay" || scope === "episode")
            ? { screenplayId }
            : {}),
          ...(episodeId && scope === "episode" ? { episodeId } : {}),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setError(err?.error || dict.common.saveError);
        return;
      }

      const blob = await res.blob();
      const disp = res.headers.get("Content-Disposition") || "";
      const match = disp.match(/filename="([^"]+)"/);
      const fileName = match?.[1] || `export.${format}`;

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onClose();
    } catch {
      setError(dict.common.saveError);
    } finally {
      setExporting(false);
    }
  }

  const formats = allowedFormatsForScope(scope);

  return (
    <Modal
      open={open}
      title={dict.exportImport.exportTitle}
      onClose={onClose}
      maxWidth="max-w-md"
    >
      <form onSubmit={handleExport} className="space-y-4">
        <Select
          label={dict.exportImport.scopeLabel}
          value={scope}
          onChange={(e) => handleScopeChange(e.target.value as ExportScope)}
        >
          {screenplayId && (
            <option value="screenplay">
              {dict.exportImport.scopes.screenplay}
            </option>
          )}
          {episodeId && (
            <option value="episode">
              {dict.exportImport.scopes.episode}
            </option>
          )}
          <option value="story_bible">
            {dict.exportImport.scopes.story_bible}
          </option>
          <option value="characters">
            {dict.exportImport.scopes.characters}
          </option>
          <option value="documents">
            {dict.exportImport.scopes.documents}
          </option>
          <option value="project">{dict.exportImport.scopes.project}</option>
        </Select>

        <Select
          label={dict.exportImport.formatLabel}
          value={format}
          onChange={(e) => setFormat(e.target.value as ExportFormat)}
        >
          {formats.map((f) => (
            <option key={f} value={f}>
              {dict.exportImport.formats[f]}
            </option>
          ))}
        </Select>

        {error && (
          <div className="rounded border border-[var(--status-danger)]/30 bg-[var(--status-danger-bg)] px-3 py-2 text-xs text-[var(--status-danger)]">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {dict.common.cancel}
          </Button>
          <Button type="submit" variant="primary" disabled={exporting}>
            <Download className="h-3.5 w-3.5" />
            {exporting
              ? dict.exportImport.exporting
              : dict.exportImport.downloadExport}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
