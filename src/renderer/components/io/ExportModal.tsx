import React, { useEffect, useState } from "react";
import { CheckCircle2, Download } from "lucide-react";
import type {
  ExportFormat,
  ExportScope,
  ExportToFileResultDto,
} from "@shared/contracts/io.contract";
import { desktopApi } from "@renderer/api/client";
import { Button } from "@renderer/components/ui/Button";
import { Select } from "@renderer/components/ui/FormFields";
import { Modal } from "@renderer/components/ui/Modal";
import { useI18n } from "@renderer/providers/I18nProvider";

export function ExportModal({
  open,
  projectId,
  screenplayId,
  defaultScope = "screenplay",
  onClose,
}: {
  open: boolean;
  projectId: string;
  screenplayId?: string;
  defaultScope?: ExportScope;
  onClose: () => void;
}) {
  const { dict } = useI18n();
  const [scope, setScope] = useState<ExportScope>(
    screenplayId ? defaultScope : defaultScope === "screenplay" ? "project" : defaultScope
  );
  const [format, setFormat] = useState<ExportFormat>(
    scope === "project" ? "zip" : "pdf"
  );
  const [includeTitlePage, setIncludeTitlePage] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [savedResult, setSavedResult] = useState<ExportToFileResultDto | null>(
    null
  );

  useEffect(() => {
    if (open) {
      const nextScope: ExportScope =
        !screenplayId && defaultScope === "screenplay" ? "project" : defaultScope;
      setScope(nextScope);
      setFormat(nextScope === "project" ? "zip" : "pdf");
      setError("");
      setSavedResult(null);
    }
  }, [open, defaultScope, screenplayId]);

  function allowedFormatsForScope(s: ExportScope): ExportFormat[] {
    if (s === "project") return ["zip"];
    if (s === "screenplay") return ["pdf", "fdx", "fountain", "docx", "txt"];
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
    setSavedResult(null);
    try {
      const res = await desktopApi.io.exportToFile({
        projectId,
        scope,
        format,
        ...(screenplayId && scope === "screenplay" ? { screenplayId } : {}),
        includeTitlePage,
      });
      if (!res.canceled && res.savedPath) {
        setSavedResult(res);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : dict.common.saveError);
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
      <form onSubmit={(e) => void handleExport(e)} className="space-y-4">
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

        {scope === "screenplay" && format === "pdf" && (
          <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={includeTitlePage}
              onChange={(e) => setIncludeTitlePage(e.target.checked)}
            />
            Title Page (PDF)
          </label>
        )}

        {savedResult && savedResult.savedPath && (
          <div className="rounded-lg border border-[var(--status-saved)] bg-[var(--status-saved-bg)] p-3 text-xs text-[var(--status-saved)]">
            <div className="flex items-center gap-1.5 font-semibold">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{dict.common.saved}</span>
            </div>
            <div className="mt-1 break-all font-mono text-[11px]">
              {savedResult.savedPath}
            </div>
            <div className="mt-1 text-[11px]">
              {Math.max(1, Math.round(savedResult.byteSize / 1024))} KB
              {savedResult.pageCount !== undefined
                ? ` · ${savedResult.pageCount} pages`
                : ""}
            </div>
          </div>
        )}

        {error && (
          <div className="rounded border border-[var(--status-danger)]/30 bg-[var(--status-danger-bg)] px-3 py-2 text-xs text-[var(--status-danger)]">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {dict.common.close}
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
