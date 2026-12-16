import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import {
  PROJECT_STATUSES,
  PROJECT_TYPES,
  SCRIPT_FORMATS,
  type ProjectStatus,
  type ProjectType,
  type ScriptFormat,
} from "@shared/domain/enums";
import { desktopApi } from "@renderer/api/client";
import { AppShell } from "@renderer/components/layout/AppShell";
import { Button } from "@renderer/components/ui/Button";
import {
  FieldLabel,
  SelectInput,
  TextArea,
  TextInput,
} from "@renderer/components/ui/FormFields";
import { useI18n } from "@renderer/providers/I18nProvider";

export function NewProjectPage() {
  const { dict, locale } = useI18n();
  const navigate = useNavigate();

  const [title, setTitle] = useState("");
  const [projectType, setProjectType] = useState<ProjectType>("feature_film");
  const [genre, setGenre] = useState("");
  const [writingLanguage, setWritingLanguage] = useState<string>(locale);
  const [targetMarket, setTargetMarket] = useState("");
  const [scriptFormat, setScriptFormat] =
    useState<ScriptFormat>("international");
  const [status, setStatus] = useState<ProjectStatus>("idea");
  const [logline, setLogline] = useState("");
  const [shortDescription, setShortDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const created = await desktopApi.projects.create({
        title: title.trim(),
        projectType,
        genre: genre.trim(),
        writingLanguage: writingLanguage.trim() || "vi",
        targetMarket: targetMarket.trim(),
        scriptFormat,
        status,
        logline: logline.trim(),
        shortDescription: shortDescription.trim(),
      });
      navigate(`/projects/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell
      pageTitle={dict.projects.createTitle}
      pageSubtitle={dict.projects.createSubtitle}
      headerActions={
        <Button
          size="sm"
          variant="secondary"
          onClick={() => navigate("/projects")}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {dict.common.back}
        </Button>
      }
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="mx-auto max-w-3xl space-y-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6"
      >
        {error && (
          <div
            className="rounded-md border p-3 text-sm"
            style={{
              borderColor: "var(--status-danger)",
              backgroundColor: "var(--status-danger-bg)",
              color: "var(--status-danger)",
            }}
          >
            {error}
          </div>
        )}

        <div>
          <FieldLabel required>{dict.projects.fields.title}</FieldLabel>
          <TextInput
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={dict.projects.fields.titlePlaceholder}
            required
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel>{dict.projects.fields.projectType}</FieldLabel>
            <SelectInput
              value={projectType}
              onChange={(e) => setProjectType(e.target.value as ProjectType)}
            >
              {PROJECT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {dict.projects.types[t]}
                </option>
              ))}
            </SelectInput>
          </div>

          <div>
            <FieldLabel>{dict.projects.fields.status}</FieldLabel>
            <SelectInput
              value={status}
              onChange={(e) => setStatus(e.target.value as ProjectStatus)}
            >
              {PROJECT_STATUSES.filter((s) => s !== "archived").map((s) => (
                <option key={s} value={s}>
                  {dict.projects.statuses[s]}
                </option>
              ))}
            </SelectInput>
          </div>

          <div>
            <FieldLabel>{dict.projects.fields.genre}</FieldLabel>
            <TextInput
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              placeholder={dict.projects.fields.genrePlaceholder}
            />
          </div>

          <div>
            <FieldLabel
              hint={dict.projects.fields.writingLanguageHint}
            >
              {dict.projects.fields.writingLanguage}
            </FieldLabel>
            <TextInput
              value={writingLanguage}
              onChange={(e) => setWritingLanguage(e.target.value)}
            />
          </div>

          <div>
            <FieldLabel>{dict.projects.fields.targetMarket}</FieldLabel>
            <TextInput
              value={targetMarket}
              onChange={(e) => setTargetMarket(e.target.value)}
              placeholder={dict.projects.fields.targetMarketPlaceholder}
            />
          </div>

          <div>
            <FieldLabel>{dict.projects.fields.scriptFormat}</FieldLabel>
            <SelectInput
              value={scriptFormat}
              onChange={(e) => setScriptFormat(e.target.value as ScriptFormat)}
            >
              {SCRIPT_FORMATS.map((fmt) => (
                <option key={fmt} value={fmt}>
                  {dict.projects.formats[fmt]}
                </option>
              ))}
            </SelectInput>
          </div>
        </div>

        {scriptFormat === "vietnamese_custom" && (
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-xs text-[var(--text-secondary)]">
            {dict.projects.formats.vietnameseDisclaimer}
          </div>
        )}

        <div>
          <FieldLabel>{dict.projects.fields.logline}</FieldLabel>
          <TextArea
            rows={2}
            value={logline}
            onChange={(e) => setLogline(e.target.value)}
            placeholder={dict.projects.fields.loglinePlaceholder}
          />
        </div>

        <div>
          <FieldLabel>{dict.projects.fields.shortDescription}</FieldLabel>
          <TextArea
            rows={3}
            value={shortDescription}
            onChange={(e) => setShortDescription(e.target.value)}
            placeholder={dict.projects.fields.shortDescriptionPlaceholder}
          />
        </div>

        <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
          <Button
            type="button"
            variant="secondary"
            onClick={() => navigate("/projects")}
            disabled={busy}
          >
            {dict.common.cancel}
          </Button>
          <Button type="submit" disabled={busy || !title.trim()}>
            {busy ? dict.common.loading : dict.common.create}
          </Button>
        </div>
      </form>
    </AppShell>
  );
}
