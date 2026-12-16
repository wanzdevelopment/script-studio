"use client";

import React, { useState } from "react";
import { Download, Upload } from "lucide-react";
import {
  AppShell,
  type AppShellUser,
} from "@/components/layout/AppShell";
import { useI18n } from "@/components/providers/I18nProvider";
import { useTheme } from "@/components/providers/ThemeProvider";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/FormFields";
import { SaveStatusBadge, type SaveState } from "@/components/ui/SaveStatusBadge";
import type { Locale } from "@/i18n";
import {
  FONT_FAMILIES,
  PAPER_SIZES,
  SCRIPT_FORMATS,
  type FontFamily,
  type UiTheme,
} from "@/lib/domain/enums";
import { FONT_FAMILY_LABELS } from "@/lib/screenplay/formatting";

interface SettingsUser extends AppShellUser {
  defaultWritingLanguage: string;
  defaultScriptFormat: string;
  defaultPaperSize: string;
  defaultFont: string;
  autosaveIntervalSec: number;
}

interface SettingsWorkspace {
  id: string;
  name: string;
  description: string;
}

export function SettingsClient({
  initialUser,
  initialWorkspace,
}: {
  initialUser: SettingsUser;
  initialWorkspace: SettingsWorkspace;
}) {
  const { dict, setLocale } = useI18n();
  const { setTheme } = useTheme();

  const [displayName, setDisplayName] = useState(initialUser.displayName);
  const [workspaceName, setWorkspaceName] = useState(initialWorkspace.name);
  const [workspaceDescription, setWorkspaceDescription] = useState(
    initialWorkspace.description
  );
  const [uiLanguage, setUiLanguage] = useState<Locale>(
    initialUser.uiLanguage === "en" ? "en" : "vi"
  );
  const [defaultWritingLanguage, setDefaultWritingLanguage] = useState(
    initialUser.defaultWritingLanguage
  );
  const [defaultScriptFormat, setDefaultScriptFormat] = useState(
    initialUser.defaultScriptFormat
  );
  const [defaultPaperSize, setDefaultPaperSize] = useState(
    initialUser.defaultPaperSize
  );
  const [defaultFont, setDefaultFont] = useState(initialUser.defaultFont);
  const [selectedTheme, setSelectedTheme] = useState<UiTheme>(
    initialUser.theme === "dark" ? "dark" : "light"
  );
  const [autosaveIntervalSec, setAutosaveIntervalSec] = useState(
    initialUser.autosaveIntervalSec
  );

  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [restoringBackup, setRestoringBackup] = useState(false);
  const [restoreResult, setRestoreResult] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaveState("saving");
    setSavedNotice(false);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: displayName.trim(),
          workspaceName: workspaceName.trim(),
          workspaceDescription: workspaceDescription.trim(),
          uiLanguage,
          defaultWritingLanguage,
          defaultScriptFormat,
          defaultPaperSize,
          defaultFont,
          theme: selectedTheme,
          autosaveIntervalSec: Number(autosaveIntervalSec),
        }),
      });
      if (!res.ok) {
        setSaveState("error");
        return;
      }
      await setLocale(uiLanguage, false);
      await setTheme(selectedTheme, false);
      setSaveState("saved");
      setLastSavedAt(new Date());
      setSavedNotice(true);
    } catch {
      setSaveState("error");
    }
  }

  return (
    <AppShell
      user={{ ...initialUser, displayName }}
      workspace={{ ...initialWorkspace, name: workspaceName }}
      pageTitle={dict.settings.title}
      pageSubtitle={dict.settings.subtitle}
      headerActions={
        <SaveStatusBadge state={saveState} lastSavedAt={lastSavedAt} />
      }
    >
      <div className="mx-auto max-w-3xl space-y-6">
        <form onSubmit={onSubmit} className="space-y-6">
          {/* Profile & Workspace */}
          <section className="space-y-4 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              {dict.settings.profileSection}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={dict.settings.displayName}
                required
                value={displayName}
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  setSaveState("unsaved");
                }}
              />
              <Input
                label={dict.settings.email}
                value={initialUser.email}
                disabled
              />
            </div>
            <Input
              label={dict.settings.workspaceName}
              required
              value={workspaceName}
              onChange={(e) => {
                setWorkspaceName(e.target.value);
                setSaveState("unsaved");
              }}
            />
            <Textarea
              label={dict.settings.workspaceDescription}
              rows={2}
              value={workspaceDescription}
              onChange={(e) => {
                setWorkspaceDescription(e.target.value);
                setSaveState("unsaved");
              }}
            />
          </section>

          {/* Bilingual & Theme */}
          <section className="space-y-4 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {dict.settings.localizationSection}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {dict.settings.localizationNote}
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label={dict.settings.uiLanguage}
                value={uiLanguage}
                onChange={(e) => {
                  setUiLanguage(e.target.value as Locale);
                  setSaveState("unsaved");
                }}
              >
                <option value="vi">Tiếng Việt</option>
                <option value="en">English</option>
              </Select>
              <Select
                label={dict.settings.theme}
                value={selectedTheme}
                onChange={(e) => {
                  setSelectedTheme(e.target.value as UiTheme);
                  setSaveState("unsaved");
                }}
              >
                <option value="light">{dict.common.themeLight}</option>
                <option value="dark">{dict.common.themeDark}</option>
              </Select>
            </div>
          </section>

          {/* Defaults */}
          <section className="space-y-4 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              {dict.settings.defaultsSection}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label={dict.settings.defaultWritingLanguage}
                value={defaultWritingLanguage}
                onChange={(e) => {
                  setDefaultWritingLanguage(e.target.value);
                  setSaveState("unsaved");
                }}
              >
                <option value="vi">Tiếng Việt</option>
                <option value="en">English</option>
                <option value="bilingual">Song ngữ / Bilingual</option>
              </Select>
              <Select
                label={dict.settings.defaultScriptFormat}
                value={defaultScriptFormat}
                onChange={(e) => {
                  setDefaultScriptFormat(e.target.value);
                  setSaveState("unsaved");
                }}
              >
                {SCRIPT_FORMATS.map((sf) => (
                  <option key={sf} value={sf}>
                    {dict.projects.formats[sf]}
                  </option>
                ))}
              </Select>
              <Select
                label={dict.settings.defaultPaperSize}
                value={defaultPaperSize}
                onChange={(e) => {
                  setDefaultPaperSize(e.target.value);
                  setSaveState("unsaved");
                }}
              >
                {PAPER_SIZES.map((ps) => (
                  <option key={ps} value={ps}>
                    {ps === "us_letter" ? "US Letter" : "A4"}
                  </option>
                ))}
              </Select>
              <Select
                label={dict.settings.defaultFont}
                value={defaultFont}
                onChange={(e) => {
                  setDefaultFont(e.target.value);
                  setSaveState("unsaved");
                }}
              >
                {FONT_FAMILIES.map((ff) => (
                  <option key={ff} value={ff}>
                    {FONT_FAMILY_LABELS[ff as FontFamily] ?? ff.replaceAll("_", " ")}
                  </option>
                ))}
              </Select>
            </div>
          </section>

          {/* Autosave */}
          <section className="space-y-4 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              {dict.settings.autosaveSection}
            </h2>
            <div className="max-w-xs">
              <Input
                label={dict.settings.autosaveIntervalSec}
                type="number"
                min={2}
                max={120}
                value={autosaveIntervalSec}
                onChange={(e) => {
                  setAutosaveIntervalSec(Number(e.target.value));
                  setSaveState("unsaved");
                }}
              />
            </div>
          </section>

          {savedNotice && (
            <div className="rounded border border-[var(--status-saved)]/30 bg-[var(--status-saved-bg)] px-4 py-2.5 text-xs text-[var(--status-saved)]">
              {dict.settings.settingsSaved}
            </div>
          )}

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              disabled={saveState === "saving"}
            >
              {dict.settings.saveSettings}
            </Button>
          </div>
        </form>

        {/* Data Backup & Restore */}
        <section className="space-y-4 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            {dict.settings.backupSection}
          </h2>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            {dict.settings.backupDescription}
          </p>
          <div>
            <a href="/api/settings/export-account">
              <Button type="button" variant="secondary">
                <Download className="h-4 w-4" />
                {dict.settings.downloadBackup}
              </Button>
            </a>
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-4 space-y-2.5">
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">
              {dict.exportImport.restoreBackupTitle}
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              {dict.exportImport.restoreBackupDesc}
            </p>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-muted)]">
              <Upload className="h-3.5 w-3.5" />
              {restoringBackup
                ? dict.common.loading
                : dict.exportImport.restoreBackupAction}
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                disabled={restoringBackup}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setRestoringBackup(true);
                  setRestoreError("");
                  setRestoreResult(null);
                  try {
                    const text = await file.text();
                    const parsed = JSON.parse(text);
                    const res = await fetch("/api/settings/restore-backup", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ backupJson: parsed }),
                    });
                    if (!res.ok) {
                      const err = await res.json().catch(() => ({}));
                      setRestoreError(err?.error || dict.common.saveError);
                      return;
                    }
                    const stats = await res.json();
                    setRestoreResult(
                      `${dict.exportImport.restoreBackupSuccess}: ${stats.restoredProjectsCount} projects, ${stats.restoredDocumentsCount} docs, ${stats.restoredIdeasCount} ideas`
                    );
                  } catch {
                    setRestoreError(dict.common.saveError);
                  } finally {
                    setRestoringBackup(false);
                    e.target.value = "";
                  }
                }}
              />
            </label>
            {restoreResult && (
              <div className="rounded border border-[var(--status-saved)]/30 bg-[var(--status-saved-bg)] px-3 py-2 text-xs text-[var(--status-saved)]">
                {restoreResult}
              </div>
            )}
            {restoreError && (
              <div className="rounded border border-[var(--status-danger)]/30 bg-[var(--status-danger-bg)] px-3 py-2 text-xs text-[var(--status-danger)]">
                {restoreError}
              </div>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
