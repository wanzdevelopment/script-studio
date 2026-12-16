"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArrowLeft,
  BookOpen,
  Copy,
  Download,
  FileText,
  Film,
  ImagePlus,
  Layers,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { ExportModal } from "@/components/io/ExportModal";
import { ImportScreenplayModal } from "@/components/io/ImportScreenplayModal";
import {
  AppShell,
  type AppShellUser,
  type AppShellWorkspace,
} from "@/components/layout/AppShell";
import { useI18n } from "@/components/providers/I18nProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/FormFields";
import { ConfirmDialog } from "@/components/ui/Modal";
import { SaveStatusBadge, type SaveState } from "@/components/ui/SaveStatusBadge";
import type { Dictionary } from "@/i18n";
import {
  DOCUMENT_TYPES,
  FONT_FAMILIES,
  HEADING_STYLE_RULES,
  isEpisodicProjectType,
  PAPER_SIZES,
  PROJECT_STATUSES,
  PROJECT_TYPES,
  safeJsonParse,
  SCENE_NUMBERING_RULES,
  SCRIPT_FORMATS,
  STRUCTURE_TYPES,
  type FontFamily,
  type HeadingStyleRule,
  type PageMargins,
  type SceneNumberingRule,
  type VietnameseFormatConfig,
} from "@/lib/domain/enums";
import { formatDateTime } from "@/lib/format";
import { FONT_FAMILY_LABELS } from "@/lib/screenplay/formatting";

interface ProjectDetailData {
  id: string;
  title: string;
  projectType: string;
  genre: string;
  writingLanguage: string;
  targetMarket: string;
  scriptFormat: string;
  shortDescription: string;
  logline: string;
  status: string;
  structureType: string;
  customStructureJson: string;
  coverImageAttachmentId: string | null;
  createdAt: string;
  updatedAt: string;
  settings: {
    paperSize: string;
    fontFamily: string;
    fontSizePt: number;
    lineHeight: number;
    marginsJson: string;
    sceneNumberingRule: string;
    headingStyleRule: string;
    vietnameseFormatConfigJson: string;
    minutesPerPageEstimate: number;
  } | null;
  screenplays: Array<{
    id: string;
    title: string;
    formatStandard: string;
    pageCount: number;
    wordCount: number;
    sceneCount: number;
    updatedAt: string;
  }>;
  seasons: Array<{
    id: string;
    seasonNumber: number;
    title: string;
    episodes: Array<{ id: string; episodeNumber: number; title: string }>;
  }>;
  documents: Array<{
    id: string;
    title: string;
    docType: string;
    currentRevision: number;
    updatedAt: string;
  }>;
}

export function ProjectDetailClient({
  projectId,
  user,
  workspace,
}: {
  projectId: string;
  user: AppShellUser;
  workspace: AppShellWorkspace;
}) {
  const { dict, locale } = useI18n();
  const router = useRouter();

  const [project, setProject] = useState<ProjectDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<
    "overview" | "format" | "documents"
  >("overview");

  // Overview editable fields
  const [title, setTitle] = useState("");
  const [projectType, setProjectType] = useState("feature_film");
  const [genre, setGenre] = useState("");
  const [writingLanguage, setWritingLanguage] = useState("vi");
  const [targetMarket, setTargetMarket] = useState("");
  const [scriptFormat, setScriptFormat] = useState("international");
  const [status, setStatus] = useState("idea");
  const [structureType, setStructureType] = useState("three_act");
  const [customStructureNotes, setCustomStructureNotes] = useState("");
  const [shortDescription, setShortDescription] = useState("");
  const [logline, setLogline] = useState("");

  // Format settings fields
  const [paperSize, setPaperSize] = useState("us_letter");
  const [fontFamily, setFontFamily] = useState("courier_prime");
  const [fontSizePt, setFontSizePt] = useState(12);
  const [lineHeight, setLineHeight] = useState(1.0);
  const [margins, setMargins] = useState<PageMargins>({
    topIn: 1,
    bottomIn: 1,
    leftIn: 1.5,
    rightIn: 1,
  });
  const [sceneNumberingRule, setSceneNumberingRule] = useState("auto_numeric");
  const [headingStyleRule, setHeadingStyleRule] = useState("uppercase");
  const [minutesPerPageEstimate, setMinutesPerPageEstimate] = useState(1.0);
  const [viConfig, setViConfig] = useState<VietnameseFormatConfig>({
    sceneHeadingPrefixStyle: "noi_ngoai_vi",
    dialogueAlignment: "indented",
    characterCueUppercase: true,
    showDirectorNotesElement: true,
    customProductionNote: "",
  });

  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [coverUploading, setCoverUploading] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [confirmTrash, setConfirmTrash] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  // Quick new document inside project
  const [newDocTitle, setNewDocTitle] = useState("");
  const [newDocType, setNewDocType] = useState("treatment");
  const [creatingDoc, setCreatingDoc] = useState(false);

  // Quick new screenplay inside project
  const [newSpTitle, setNewSpTitle] = useState("");
  const [creatingSp, setCreatingSp] = useState(false);

  const [exportOpen, setExportOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const hydrateFromProject = useCallback((p: ProjectDetailData) => {
    setProject(p);
    setTitle(p.title);
    setProjectType(p.projectType);
    setGenre(p.genre);
    setWritingLanguage(p.writingLanguage);
    setTargetMarket(p.targetMarket);
    setScriptFormat(p.scriptFormat);
    setStatus(p.status);
    setStructureType(p.structureType);
    const parsedStruct = safeJsonParse<{ notes?: string }>(
      p.customStructureJson,
      {}
    );
    setCustomStructureNotes(parsedStruct.notes || "");
    setShortDescription(p.shortDescription);
    setLogline(p.logline);

    if (p.settings) {
      setPaperSize(p.settings.paperSize);
      setFontFamily(p.settings.fontFamily);
      setFontSizePt(p.settings.fontSizePt);
      setLineHeight(p.settings.lineHeight);
      setMargins(
        safeJsonParse<PageMargins>(p.settings.marginsJson, {
          topIn: 1,
          bottomIn: 1,
          leftIn: 1.5,
          rightIn: 1,
        })
      );
      setSceneNumberingRule(p.settings.sceneNumberingRule);
      setHeadingStyleRule(p.settings.headingStyleRule);
      setMinutesPerPageEstimate(p.settings.minutesPerPageEstimate);
      setViConfig(
        safeJsonParse<VietnameseFormatConfig>(
          p.settings.vietnameseFormatConfigJson,
          {
            sceneHeadingPrefixStyle: "noi_ngoai_vi",
            dialogueAlignment: "indented",
            characterCueUppercase: true,
            showDirectorNotesElement: true,
            customProductionNote: "",
          }
        )
      );
    }
    setLastSavedAt(new Date(p.updatedAt));
    setSaveState("saved");
  }, []);

  const fetchProject = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/projects/${projectId}`);
      if (res.ok) {
        const data = await res.json();
        hydrateFromProject(data.project);
      }
    } finally {
      setLoading(false);
    }
  }, [projectId, hydrateFromProject]);

  useEffect(() => {
    fetchProject();
  }, [fetchProject]);

  async function saveOverview(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaveState("saving");
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          projectType,
          genre: genre.trim(),
          writingLanguage,
          targetMarket: targetMarket.trim(),
          scriptFormat,
          status,
          structureType,
          customStructureJson: JSON.stringify({ notes: customStructureNotes }),
          shortDescription: shortDescription.trim(),
          logline: logline.trim(),
        }),
      });
      if (!res.ok) {
        setSaveState("error");
        return;
      }
      const data = await res.json();
      hydrateFromProject(data.project);
    } catch {
      setSaveState("error");
    }
  }

  async function saveFormatSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaveState("saving");
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scriptFormat,
          settings: {
            paperSize,
            fontFamily,
            fontSizePt: Number(fontSizePt),
            lineHeight: Number(lineHeight),
            margins,
            sceneNumberingRule,
            headingStyleRule,
            minutesPerPageEstimate: Number(minutesPerPageEstimate),
            vietnameseFormatConfig: viConfig,
          },
        }),
      });
      if (!res.ok) {
        setSaveState("error");
        return;
      }
      const data = await res.json();
      hydrateFromProject(data.project);
    } catch {
      setSaveState("error");
    }
  }

  async function handleCoverUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCoverUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("projectId", projectId);
      const uploadRes = await fetch("/api/attachments", {
        method: "POST",
        body: formData,
      });
      if (!uploadRes.ok) return;
      const { attachment } = await uploadRes.json();

      const patchRes = await fetch(`/api/projects/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ coverImageAttachmentId: attachment.id }),
      });
      if (patchRes.ok) {
        const data = await patchRes.json();
        hydrateFromProject(data.project);
      }
    } finally {
      setCoverUploading(false);
    }
  }

  async function handleRemoveCover() {
    if (!project?.coverImageAttachmentId) return;
    const oldId = project.coverImageAttachmentId;
    const patchRes = await fetch(`/api/projects/${projectId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ coverImageAttachmentId: null }),
    });
    if (patchRes.ok) {
      await fetch(`/api/attachments/${oldId}`, { method: "DELETE" });
      const data = await patchRes.json();
      hydrateFromProject(data.project);
    }
  }

  async function handleCreateDocInProject(e: React.FormEvent) {
    e.preventDefault();
    if (!newDocTitle.trim()) return;
    setCreatingDoc(true);
    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newDocTitle.trim(),
          docType: newDocType,
          projectId,
          content: "",
        }),
      });
      if (res.ok) {
        const { document } = await res.json();
        router.push(`/documents/${document.id}`);
      }
    } finally {
      setCreatingDoc(false);
    }
  }

  async function handleDuplicate() {
    setActionBusy(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/duplicate`, {
        method: "POST",
      });
      if (res.ok) {
        const { project: copy } = await res.json();
        router.push(`/projects/${copy.id}`);
      }
    } finally {
      setActionBusy(false);
    }
  }

  async function handleArchive() {
    setActionBusy(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/archive`, {
        method: "POST",
      });
      if (res.ok) {
        router.push("/archive");
      }
    } finally {
      setActionBusy(false);
    }
  }

  async function handleTrash() {
    setActionBusy(true);
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        router.push("/projects");
      }
    } finally {
      setActionBusy(false);
    }
  }

  if (loading || !project) {
    return (
      <AppShell user={user} workspace={workspace} pageTitle={dict.common.loading}>
        <div className="text-sm text-[var(--text-muted)]">
          {dict.common.loading}
        </div>
      </AppShell>
    );
  }

  const episodic = isEpisodicProjectType(project.projectType);
  const structureNote = episodic
    ? dict.projects.detail.structureSeriesNote
    : project.projectType === "short_film"
      ? dict.projects.detail.structureShortNote
      : dict.projects.detail.structureFeatureNote;

  const contextPanel = (
    <div className="space-y-4">
      {project.coverImageAttachmentId ? (
        <div className="space-y-2">
          <img
            src={`/api/attachments/${project.coverImageAttachmentId}`}
            alt={project.title}
            className="h-36 w-full rounded-md border border-[var(--border-subtle)] object-cover"
          />
          <Button
            variant="ghost"
            size="sm"
            className="w-full"
            onClick={handleRemoveCover}
          >
            {dict.projects.detail.removeCover}
          </Button>
        </div>
      ) : (
        <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-5 text-center hover:border-[var(--accent-primary)]">
          <ImagePlus className="h-5 w-5 text-[var(--text-muted)]" />
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            {coverUploading
              ? dict.common.loading
              : dict.projects.detail.uploadCover}
          </span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            onChange={handleCoverUpload}
            disabled={coverUploading}
          />
        </label>
      )}

      <div className="space-y-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-xs">
        <div className="flex justify-between">
          <span className="text-[var(--text-muted)]">
            {dict.common.createdAt}
          </span>
          <span>{formatDateTime(project.createdAt, locale)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[var(--text-muted)]">
            {dict.common.updatedAt}
          </span>
          <span>{formatDateTime(project.updatedAt, locale)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[var(--text-muted)]">
            {dict.projects.fields.writingLanguage}
          </span>
          <span className="uppercase">{project.writingLanguage}</span>
        </div>
      </div>

      <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
        <Button
          variant="secondary"
          size="sm"
          className="w-full justify-start"
          disabled={actionBusy}
          onClick={handleDuplicate}
        >
          <Copy className="h-3.5 w-3.5" />
          {dict.common.duplicate}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          className="w-full justify-start"
          onClick={() => setConfirmArchive(true)}
        >
          <Archive className="h-3.5 w-3.5" />
          {dict.common.archive}
        </Button>
        <Button
          variant="danger"
          size="sm"
          className="w-full justify-start"
          onClick={() => setConfirmTrash(true)}
        >
          <Trash2 className="h-3.5 w-3.5" />
          {dict.common.delete}
        </Button>
      </div>
    </div>
  );

  return (
    <AppShell
      user={user}
      workspace={workspace}
      pageTitle={project.title}
      pageSubtitle={
        dict.projects.types[
          project.projectType as keyof Dictionary["projects"]["types"]
        ] || project.projectType
      }
      contextPanelTitle={dict.projects.detail.metadataSummary}
      contextPanel={contextPanel}
      headerActions={
        <div className="flex items-center gap-2">
          <SaveStatusBadge state={saveState} lastSavedAt={lastSavedAt} />
          {episodic && (
            <Link href={`/projects/${project.id}/series`}>
              <Button variant="primary" size="sm">
                <Layers className="h-3.5 w-3.5" />
                {dict.series.openSeriesHub}
              </Button>
            </Link>
          )}
          <Link href={`/projects/${project.id}/story`}>
            <Button variant="secondary" size="sm">
              <BookOpen className="h-3.5 w-3.5" />
              {dict.story.openStoryHub}
            </Button>
          </Link>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setImportOpen(true)}
          >
            <Upload className="h-3.5 w-3.5" />
            {dict.exportImport.importTitle}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setExportOpen(true)}
          >
            <Download className="h-3.5 w-3.5" />
            {dict.common.download}
          </Button>
          <Link href="/projects">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="h-3.5 w-3.5" />
              {dict.common.back}
            </Button>
          </Link>
        </div>
      }
    >
      {/* Tabs */}
      <div className="mb-4 flex flex-wrap gap-1 border-b border-[var(--border-subtle)]">
        {(
          [
            ["overview", dict.projects.detail.overviewTab],
            ["format", dict.projects.detail.formatSettingsTab],
            [
              "documents",
              `${dict.projects.detail.documentsTab} (${project.documents.length})`,
            ],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`border-b-2 px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
              activeTab === key
                ? "border-[var(--accent-primary)] text-[var(--text-primary)]"
                : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === "overview" && (
        <div className="space-y-6">
          {/* Quick Story Development Jump Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
              <BookOpen className="h-4 w-4 text-[var(--accent-primary)]" />
              <span>{dict.story.hubTitle}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["logline", dict.story.tabs.loglineSynopsis],
                  ["bible", dict.story.tabs.storyBible],
                  ["characters", dict.story.tabs.characters],
                  ["structure", dict.story.tabs.structure],
                  ["beats", dict.story.tabs.beatSheet],
                  ["timeline", dict.story.tabs.timeline],
                  ["notes", dict.story.tabs.notes],
                ] as const
              ).map(([tabKey, label]) => (
                <Link key={tabKey} href={`/projects/${project.id}/story?tab=${tabKey}`}>
                  <Button size="sm" variant="secondary">
                    {label}
                  </Button>
                </Link>
              ))}
            </div>
          </div>

          <form
            onSubmit={saveOverview}
            className="space-y-4 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
          >
            <Input
              label={dict.projects.fields.title}
              required
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setSaveState("unsaved");
              }}
            />

            <div className="grid gap-4 sm:grid-cols-3">
              <Select
                label={dict.projects.fields.projectType}
                value={projectType}
                onChange={(e) => {
                  setProjectType(e.target.value);
                  setSaveState("unsaved");
                }}
              >
                {PROJECT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {dict.projects.types[t]}
                  </option>
                ))}
              </Select>

              <Select
                label={dict.projects.fields.status}
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setSaveState("unsaved");
                }}
              >
                {PROJECT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {dict.projects.statuses[s]}
                  </option>
                ))}
              </Select>

              <Select
                label={dict.projects.fields.structureType}
                value={structureType}
                onChange={(e) => {
                  setStructureType(e.target.value);
                  setSaveState("unsaved");
                }}
              >
                {STRUCTURE_TYPES.map((st) => (
                  <option key={st} value={st}>
                    {dict.projects.structures[st]}
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <Input
                label={dict.projects.fields.genre}
                value={genre}
                onChange={(e) => {
                  setGenre(e.target.value);
                  setSaveState("unsaved");
                }}
              />
              <Input
                label={dict.projects.fields.targetMarket}
                value={targetMarket}
                onChange={(e) => {
                  setTargetMarket(e.target.value);
                  setSaveState("unsaved");
                }}
              />
              <Select
                label={dict.projects.fields.writingLanguage}
                value={writingLanguage}
                onChange={(e) => {
                  setWritingLanguage(e.target.value);
                  setSaveState("unsaved");
                }}
              >
                <option value="vi">Tiếng Việt</option>
                <option value="en">English</option>
                <option value="bilingual">Song ngữ / Bilingual</option>
                <option value="other">Other</option>
              </Select>
            </div>

            <Textarea
              label={dict.projects.fields.logline}
              rows={2}
              value={logline}
              onChange={(e) => {
                setLogline(e.target.value);
                setSaveState("unsaved");
              }}
            />

            <Textarea
              label={dict.projects.fields.shortDescription}
              rows={3}
              value={shortDescription}
              onChange={(e) => {
                setShortDescription(e.target.value);
                setSaveState("unsaved");
              }}
            />

            <Textarea
              label={dict.projects.detail.customStructureLabel}
              rows={2}
              value={customStructureNotes}
              onChange={(e) => {
                setCustomStructureNotes(e.target.value);
                setSaveState("unsaved");
              }}
            />

            <div className="flex justify-end pt-2">
              <Button type="submit" variant="primary">
                {dict.projects.detail.saveProjectChanges}
              </Button>
            </div>
          </form>

          {/* Project Structure & Initialized Screenplay / Seasons */}
          <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[var(--accent-primary)]" />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {dict.projects.detail.structureTitle}
              </h2>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              {structureNote}
            </p>

            {episodic ? (
              <div className="mt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    {dict.projects.detail.seasonsHeading}
                  </span>
                  <Link href={`/projects/${project.id}/series`}>
                    <Button variant="primary" size="sm">
                      <Layers className="h-3.5 w-3.5" />
                      {dict.series.openSeriesHub}
                    </Button>
                  </Link>
                </div>
                {project.seasons.map((season) => (
                  <Link
                    key={season.id}
                    href={`/projects/${project.id}/series`}
                    className="flex items-center justify-between rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm hover:border-[var(--accent-primary)] transition-colors"
                  >
                    <span className="font-medium">{season.title}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[var(--text-muted)]">
                        {season.episodes.length} {dict.series.arcCountEpisodes}
                      </span>
                      <Badge>
                        {dict.projects.detail.seasonLabel} {season.seasonNumber}
                      </Badge>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <div className="text-xs font-medium text-[var(--text-secondary)]">
                  {dict.projects.detail.screenplaysHeading}
                </div>
                {project.screenplays.map((sp) => (
                  <div
                    key={sp.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <Film className="h-4 w-4 text-[var(--accent-primary)]" />
                      <div>
                        <div className="text-sm font-medium">{sp.title}</div>
                        <div className="text-xs text-[var(--text-muted)]">
                          {sp.pageCount} {dict.dashboard.pagesCount} ·{" "}
                          {sp.wordCount} {dict.dashboard.wordsCount} ·{" "}
                          {sp.sceneCount} {dict.dashboard.scenesCount}
                        </div>
                      </div>
                    </div>
                    <Link href={`/projects/${project.id}/screenplay/${sp.id}`}>
                      <Button variant="primary" size="sm">
                        {dict.editor.openEditor}
                      </Button>
                    </Link>
                  </div>
                ))}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newSpTitle.trim()) return;
                    setCreatingSp(true);
                    try {
                      const res = await fetch(
                        `/api/projects/${project.id}/screenplays`,
                        {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ title: newSpTitle.trim() }),
                        }
                      );
                      if (res.ok) {
                        const { screenplay } = await res.json();
                        router.push(
                          `/projects/${project.id}/screenplay/${screenplay.id}`
                        );
                      }
                    } finally {
                      setCreatingSp(false);
                    }
                  }}
                  className="flex flex-wrap gap-2 pt-1"
                >
                  <div className="min-w-48 flex-1">
                    <Input
                      placeholder={dict.editor.screenplayTitlePlaceholder}
                      value={newSpTitle}
                      onChange={(e) => setNewSpTitle(e.target.value)}
                    />
                  </div>
                  <Button
                    type="submit"
                    variant="secondary"
                    size="sm"
                    disabled={creatingSp || !newSpTitle.trim()}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {dict.editor.newScreenplay}
                  </Button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === "format" && (
        <form
          onSubmit={saveFormatSettings}
          className="space-y-4 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
        >
          <Select
            label={dict.projects.fields.scriptFormat}
            value={scriptFormat}
            onChange={(e) => {
              setScriptFormat(e.target.value);
              setSaveState("unsaved");
            }}
          >
            {SCRIPT_FORMATS.map((sf) => (
              <option key={sf} value={sf}>
                {dict.projects.formats[sf]}
              </option>
            ))}
          </Select>

          {scriptFormat === "vietnamese_custom" && (
            <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
              {dict.projects.formats.vietnameseDisclaimer}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Select
              label={dict.projects.detail.paperSize}
              value={paperSize}
              onChange={(e) => {
                setPaperSize(e.target.value);
                setSaveState("unsaved");
              }}
            >
              {PAPER_SIZES.map((ps) => (
                <option key={ps} value={ps}>
                  {ps === "us_letter" ? "US Letter (8.5 × 11 in)" : "A4 (210 × 297 mm)"}
                </option>
              ))}
            </Select>

            <Select
              label={dict.projects.detail.fontFamily}
              value={fontFamily}
              onChange={(e) => {
                setFontFamily(e.target.value);
                setSaveState("unsaved");
              }}
            >
              {FONT_FAMILIES.map((ff) => (
                <option key={ff} value={ff}>
                  {FONT_FAMILY_LABELS[ff as FontFamily] ?? ff.replaceAll("_", " ")}
                </option>
              ))}
            </Select>

            <Input
              label={dict.projects.detail.fontSizePt}
              type="number"
              min={8}
              max={24}
              value={fontSizePt}
              onChange={(e) => {
                setFontSizePt(Number(e.target.value));
                setSaveState("unsaved");
              }}
            />

            <Input
              label={dict.projects.detail.lineHeight}
              type="number"
              step={0.05}
              min={0.8}
              max={2.5}
              value={lineHeight}
              onChange={(e) => {
                setLineHeight(Number(e.target.value));
                setSaveState("unsaved");
              }}
            />
          </div>

          <div>
            <div className="mb-2 text-xs font-medium text-[var(--text-secondary)]">
              {dict.projects.detail.marginsIn}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Input
                label={dict.projects.detail.marginTop}
                type="number"
                step={0.1}
                min={0.25}
                max={3}
                value={margins.topIn}
                onChange={(e) => {
                  setMargins({ ...margins, topIn: Number(e.target.value) });
                  setSaveState("unsaved");
                }}
              />
              <Input
                label={dict.projects.detail.marginBottom}
                type="number"
                step={0.1}
                min={0.25}
                max={3}
                value={margins.bottomIn}
                onChange={(e) => {
                  setMargins({ ...margins, bottomIn: Number(e.target.value) });
                  setSaveState("unsaved");
                }}
              />
              <Input
                label={dict.projects.detail.marginLeft}
                type="number"
                step={0.1}
                min={0.5}
                max={3}
                value={margins.leftIn}
                onChange={(e) => {
                  setMargins({ ...margins, leftIn: Number(e.target.value) });
                  setSaveState("unsaved");
                }}
              />
              <Input
                label={dict.projects.detail.marginRight}
                type="number"
                step={0.1}
                min={0.25}
                max={3}
                value={margins.rightIn}
                onChange={(e) => {
                  setMargins({ ...margins, rightIn: Number(e.target.value) });
                  setSaveState("unsaved");
                }}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Select
              label={dict.projects.detail.sceneNumberingRule}
              value={sceneNumberingRule}
              onChange={(e) => {
                setSceneNumberingRule(e.target.value);
                setSaveState("unsaved");
              }}
            >
              {SCENE_NUMBERING_RULES.map((r) => (
                <option key={r} value={r}>
                  {dict.projects.detail.sceneNumberingRules[r as SceneNumberingRule]}
                </option>
              ))}
            </Select>

            <Select
              label={dict.projects.detail.headingStyleRule}
              value={headingStyleRule}
              onChange={(e) => {
                setHeadingStyleRule(e.target.value);
                setSaveState("unsaved");
              }}
            >
              {HEADING_STYLE_RULES.map((r) => (
                <option key={r} value={r}>
                  {dict.projects.detail.headingStyleRules[r as HeadingStyleRule]}
                </option>
              ))}
            </Select>

            <Input
              label={dict.projects.detail.minutesPerPage}
              type="number"
              step={0.1}
              min={0.2}
              max={5}
              hint={dict.projects.detail.runtimeDisclaimer}
              value={minutesPerPageEstimate}
              onChange={(e) => {
                setMinutesPerPageEstimate(Number(e.target.value));
                setSaveState("unsaved");
              }}
            />
          </div>

          {scriptFormat === "vietnamese_custom" && (
            <div className="space-y-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Select
                  label={dict.projects.detail.viHeadingPrefix}
                  value={viConfig.sceneHeadingPrefixStyle}
                  onChange={(e) => {
                    setViConfig({
                      ...viConfig,
                      sceneHeadingPrefixStyle: e.target.value as
                        | "noi_ngoai_vi"
                        | "int_ext"
                        | "custom",
                    });
                    setSaveState("unsaved");
                  }}
                >
                  <option value="noi_ngoai_vi">
                    {dict.projects.detail.viPrefixStyles.noi_ngoai_vi}
                  </option>
                  <option value="int_ext">
                    {dict.projects.detail.viPrefixStyles.int_ext}
                  </option>
                  <option value="custom">
                    {dict.projects.detail.viPrefixStyles.custom}
                  </option>
                </Select>

                <Select
                  label={dict.projects.detail.viDialogueAlign}
                  value={viConfig.dialogueAlignment}
                  onChange={(e) => {
                    setViConfig({
                      ...viConfig,
                      dialogueAlignment: e.target.value as
                        | "indented"
                        | "left"
                        | "tabular",
                    });
                    setSaveState("unsaved");
                  }}
                >
                  <option value="indented">
                    {dict.projects.detail.viDialogueAlignments.indented}
                  </option>
                  <option value="left">
                    {dict.projects.detail.viDialogueAlignments.left}
                  </option>
                  <option value="tabular">
                    {dict.projects.detail.viDialogueAlignments.tabular}
                  </option>
                </Select>
              </div>
              <label className="flex items-center gap-2 text-xs text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={viConfig.showDirectorNotesElement}
                  onChange={(e) => {
                    setViConfig({
                      ...viConfig,
                      showDirectorNotesElement: e.target.checked,
                    });
                    setSaveState("unsaved");
                  }}
                />
                {dict.projects.detail.viDirectorNotes}
              </label>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <Button type="submit" variant="primary">
              {dict.projects.detail.saveFormatSettings}
            </Button>
          </div>
        </form>
      )}

      {activeTab === "documents" && (
        <div className="space-y-5">
          <form
            onSubmit={handleCreateDocInProject}
            className="grid gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:grid-cols-12"
          >
            <div className="sm:col-span-6">
              <Input
                placeholder={dict.documents.docTitlePlaceholder}
                required
                value={newDocTitle}
                onChange={(e) => setNewDocTitle(e.target.value)}
              />
            </div>
            <div className="sm:col-span-4">
              <Select
                value={newDocType}
                onChange={(e) => setNewDocType(e.target.value)}
              >
                {DOCUMENT_TYPES.map((dt) => (
                  <option key={dt} value={dt}>
                    {dict.documents.types[dt]}
                  </option>
                ))}
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Button
                type="submit"
                variant="primary"
                className="w-full"
                disabled={creatingDoc}
              >
                <Plus className="h-3.5 w-3.5" />
                {dict.common.create}
              </Button>
            </div>
          </form>

          {project.documents.length === 0 ? (
            <div className="rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-muted)]">
              {dict.documents.emptyDesc}
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              {project.documents.map((doc) => {
                const typeLabel =
                  dict.documents.types[
                    doc.docType as keyof Dictionary["documents"]["types"]
                  ] || doc.docType;
                return (
                  <Link
                    key={doc.id}
                    href={`/documents/${doc.id}`}
                    className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-[var(--bg-canvas)] transition-colors"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <FileText className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {doc.title}
                        </div>
                        <div className="text-xs text-[var(--text-muted)]">
                          {typeLabel} · v{doc.currentRevision}
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 text-xs text-[var(--text-muted)]">
                      {formatDateTime(doc.updatedAt, locale)}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmArchive}
        title={dict.projects.detail.confirmArchiveTitle}
        message={dict.projects.detail.confirmArchiveMessage}
        confirmLabel={dict.common.archive}
        cancelLabel={dict.common.cancel}
        busy={actionBusy}
        onConfirm={handleArchive}
        onCancel={() => setConfirmArchive(false)}
      />

      <ConfirmDialog
        open={confirmTrash}
        title={dict.projects.detail.confirmTrashTitle}
        message={dict.projects.detail.confirmTrashMessage}
        confirmLabel={dict.common.delete}
        cancelLabel={dict.common.cancel}
        danger
        busy={actionBusy}
        onConfirm={handleTrash}
        onCancel={() => setConfirmTrash(false)}
      />

      <ExportModal
        open={exportOpen}
        projectId={project.id}
        screenplayId={project.screenplays[0]?.id}
        defaultScope="project"
        onClose={() => setExportOpen(false)}
      />

      <ImportScreenplayModal
        open={importOpen}
        projectId={project.id}
        currentScreenplayId={project.screenplays[0]?.id}
        onClose={() => setImportOpen(false)}
      />
    </AppShell>
  );
}
