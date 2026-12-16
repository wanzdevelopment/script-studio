"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import {
  AppShell,
  type AppShellUser,
  type AppShellWorkspace,
} from "@/components/layout/AppShell";
import { useI18n } from "@/components/providers/I18nProvider";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/FormFields";
import {
  PROJECT_STATUSES,
  PROJECT_TYPES,
  type ProjectStatus,
  type ProjectType,
  type ScriptFormat,
} from "@/lib/domain/enums";

export function NewProjectClient({
  user,
  workspace,
  defaults,
}: {
  user: AppShellUser;
  workspace: AppShellWorkspace;
  defaults: {
    writingLanguage: string;
    scriptFormat: string;
  };
}) {
  const { dict } = useI18n();
  const router = useRouter();

  const [title, setTitle] = useState("");
  const [projectType, setProjectType] = useState<ProjectType>("feature_film");
  const [genre, setGenre] = useState("");
  const [writingLanguage, setWritingLanguage] = useState(
    defaults.writingLanguage || "vi"
  );
  const [targetMarket, setTargetMarket] = useState("");
  const [scriptFormat, setScriptFormat] = useState<ScriptFormat>(
    defaults.scriptFormat === "vietnamese_custom"
      ? "vietnamese_custom"
      : "international"
  );
  const [status, setStatus] = useState<ProjectStatus>("idea");
  const [shortDescription, setShortDescription] = useState("");
  const [logline, setLogline] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          projectType,
          genre: genre.trim(),
          writingLanguage: writingLanguage.trim(),
          targetMarket: targetMarket.trim(),
          scriptFormat,
          status,
          shortDescription: shortDescription.trim(),
          logline: logline.trim(),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setError(err?.error || dict.common.saveError);
        return;
      }
      const data = await res.json();
      router.push(`/projects/${data.project.id}`);
      router.refresh();
    } catch {
      setError(dict.common.saveError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell
      user={user}
      workspace={workspace}
      pageTitle={dict.projects.createTitle}
      pageSubtitle={dict.projects.createSubtitle}
      headerActions={
        <Link href="/projects">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-3.5 w-3.5" />
            {dict.common.back}
          </Button>
        </Link>
      }
    >
      <form
        onSubmit={onSubmit}
        className="mx-auto max-w-3xl space-y-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6"
      >
        <Input
          label={`${dict.projects.fields.title} (${dict.common.required})`}
          name="title"
          required
          placeholder={dict.projects.fields.titlePlaceholder}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label={dict.projects.fields.projectType}
            name="projectType"
            value={projectType}
            onChange={(e) => setProjectType(e.target.value as ProjectType)}
          >
            {PROJECT_TYPES.map((t) => (
              <option key={t} value={t}>
                {dict.projects.types[t]}
              </option>
            ))}
          </Select>

          <Select
            label={dict.projects.fields.status}
            name="status"
            value={status}
            onChange={(e) => setStatus(e.target.value as ProjectStatus)}
          >
            {PROJECT_STATUSES.filter((s) => s !== "archived").map((s) => (
              <option key={s} value={s}>
                {dict.projects.statuses[s]}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={`${dict.projects.fields.genre} (${dict.common.optional})`}
            name="genre"
            placeholder={dict.projects.fields.genrePlaceholder}
            value={genre}
            onChange={(e) => setGenre(e.target.value)}
          />

          <Input
            label={`${dict.projects.fields.targetMarket} (${dict.common.optional})`}
            name="targetMarket"
            placeholder={dict.projects.fields.targetMarketPlaceholder}
            value={targetMarket}
            onChange={(e) => setTargetMarket(e.target.value)}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label={dict.projects.fields.writingLanguage}
            name="writingLanguage"
            hint={dict.projects.fields.writingLanguageHint}
            value={writingLanguage}
            onChange={(e) => setWritingLanguage(e.target.value)}
          >
            <option value="vi">Tiếng Việt</option>
            <option value="en">English</option>
            <option value="bilingual">Song ngữ / Bilingual</option>
            <option value="other">Other</option>
          </Select>

          <Select
            label={dict.projects.fields.scriptFormat}
            name="scriptFormat"
            value={scriptFormat}
            onChange={(e) => setScriptFormat(e.target.value as ScriptFormat)}
          >
            <option value="international">
              {dict.projects.formats.international}
            </option>
            <option value="vietnamese_custom">
              {dict.projects.formats.vietnamese_custom}
            </option>
          </Select>
        </div>

        {scriptFormat === "vietnamese_custom" && (
          <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
            {dict.projects.formats.vietnameseDisclaimer}
          </div>
        )}

        <Textarea
          label={`${dict.projects.fields.shortDescription} (${dict.common.optional})`}
          name="shortDescription"
          rows={3}
          placeholder={dict.projects.fields.shortDescriptionPlaceholder}
          value={shortDescription}
          onChange={(e) => setShortDescription(e.target.value)}
        />

        <Textarea
          label={`${dict.projects.fields.logline} (${dict.common.optional})`}
          name="logline"
          rows={2}
          placeholder={dict.projects.fields.loglinePlaceholder}
          value={logline}
          onChange={(e) => setLogline(e.target.value)}
        />

        {error && (
          <div className="rounded border border-[var(--status-danger)]/30 bg-[var(--status-danger-bg)] px-3 py-2 text-xs text-[var(--status-danger)]">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
          <Link href="/projects">
            <Button type="button" variant="secondary">
              {dict.common.cancel}
            </Button>
          </Link>
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? dict.common.saving : dict.common.create}
          </Button>
        </div>
      </form>
    </AppShell>
  );
}
