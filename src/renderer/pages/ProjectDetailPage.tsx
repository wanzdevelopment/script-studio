import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Archive,
  BookOpen,
  Clapperboard,
  Copy,
  Download,
  FileText,
  ImagePlus,
  Layers,
  Plus,
  ShieldCheck,
  Trash2,
  Tv,
  Upload,
  Users,
} from "lucide-react";
import type { ProjectDetailDto } from "@shared/contracts/project.contract";
import {
  FONT_FAMILIES,
  HEADING_STYLE_RULES,
  isEpisodicProjectType,
  PAPER_SIZES,
  PROJECT_STATUSES,
  PROJECT_TYPES,
  SCENE_NUMBERING_RULES,
  SCRIPT_FORMATS,
  STRUCTURE_TYPES,
  type FontFamily,
  type HeadingStyleRule,
  type PaperSize,
  type ProjectStatus,
  type ProjectType,
  type SceneNumberingRule,
  type ScriptFormat,
  type StructureType,
} from "@shared/domain/enums";
import { formatDateShort } from "@shared/utils/format";
import { desktopApi, readFileAsBase64 } from "@renderer/api/client";
import { ExportModal } from "@renderer/components/io/ExportModal";
import { ImportScreenplayModal } from "@renderer/components/io/ImportScreenplayModal";
import { AppShell } from "@renderer/components/layout/AppShell";
import { Badge } from "@renderer/components/ui/Badge";
import { Button } from "@renderer/components/ui/Button";
import {
  FieldLabel,
  SelectInput,
  TextArea,
  TextInput,
} from "@renderer/components/ui/FormFields";
import { ConfirmDialog, Modal } from "@renderer/components/ui/Modal";
import { useI18n } from "@renderer/providers/I18nProvider";

export function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { dict, locale } = useI18n();

  const [project, setProject] = useState<ProjectDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"overview" | "format" | "documents">("overview");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Editable overview fields
  const [title, setTitle] = useState("");
  const [projectType, setProjectType] = useState<ProjectType>("feature_film");
  const [status, setStatus] = useState<ProjectStatus>("idea");
  const [genre, setGenre] = useState("");
  const [writingLanguage, setWritingLanguage] = useState("vi");
  const [targetMarket, setTargetMarket] = useState("");
  const [scriptFormat, setScriptFormat] =
    useState<ScriptFormat>("international");
  const [structureType, setStructureType] =
    useState<StructureType>("three_act");
  const [logline, setLogline] = useState("");
  const [shortDescription, setShortDescription] = useState("");

  // Editable format settings
  const [paperSize, setPaperSize] = useState<PaperSize>("us_letter");
  const [fontFamily, setFontFamily] = useState<FontFamily>("courier_prime");
  const [fontSizePt, setFontSizePt] = useState(12);
  const [lineHeight, setLineHeight] = useState(1.0);
  const [marginTop, setMarginTop] = useState(1.0);
  const [marginBottom, setMarginBottom] = useState(1.0);
  const [marginLeft, setMarginLeft] = useState(1.5);
  const [marginRight, setMarginRight] = useState(1.0);
  const [sceneNumberingRule, setSceneNumberingRule] =
    useState<SceneNumberingRule>("auto_numeric");
  const [headingStyleRule, setHeadingStyleRule] =
    useState<HeadingStyleRule>("uppercase");
  const [minutesPerPageEstimate, setMinutesPerPageEstimate] = useState(1.0);
  const [viHeadingPrefix, setViHeadingPrefix] = useState<
    "noi_ngoai_vi" | "int_ext" | "custom"
  >("noi_ngoai_vi");
  const [viDialogueAlign, setViDialogueAlign] = useState<
    "indented" | "left" | "tabular"
  >("indented");
  const [viDirectorNotes, setViDirectorNotes] = useState(true);

  const [trashOpen, setTrashOpen] = useState(false);
  const [newDocOpen, setNewDocOpen] = useState(false);
  const [newDocTitle, setNewDocTitle] = useState("");
  const [newScreenplayOpen, setNewScreenplayOpen] = useState(false);
  const [newScreenplayTitle, setNewScreenplayTitle] = useState("");
  const [exportOpen, setExportOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const hydrateForm = useCallback((p: ProjectDetailDto) => {
    setTitle(p.title);
    setProjectType(p.projectType as ProjectType);
    setStatus(p.status as ProjectStatus);
    setGenre(p.genre);
    setWritingLanguage(p.writingLanguage);
    setTargetMarket(p.targetMarket);
    setScriptFormat(p.scriptFormat as ScriptFormat);
    setStructureType(p.structureType as StructureType);
    setLogline(p.logline);
    setShortDescription(p.shortDescription);

    if (p.settings) {
      setPaperSize(p.settings.paperSize as PaperSize);
      setFontFamily(p.settings.fontFamily as FontFamily);
      setFontSizePt(p.settings.fontSizePt);
      setLineHeight(p.settings.lineHeight);
      setMarginTop(p.settings.margins.topIn);
      setMarginBottom(p.settings.margins.bottomIn);
      setMarginLeft(p.settings.margins.leftIn);
      setMarginRight(p.settings.margins.rightIn);
      setSceneNumberingRule(p.settings.sceneNumberingRule as SceneNumberingRule);
      setHeadingStyleRule(p.settings.headingStyleRule as HeadingStyleRule);
      setMinutesPerPageEstimate(p.settings.minutesPerPageEstimate);
      setViHeadingPrefix(p.settings.vietnameseFormatConfig.sceneHeadingPrefixStyle);
      setViDialogueAlign(p.settings.vietnameseFormatConfig.dialogueAlignment);
      setViDirectorNotes(
        p.settings.vietnameseFormatConfig.showDirectorNotesElement
      );
    }
  }, []);

  const loadProject = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const detail = await desktopApi.projects.get(id);
      setProject(detail);
      hydrateForm(detail);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [id, hydrateForm]);

  useEffect(() => {
    void loadProject();
  }, [loadProject]);

  async function handleSaveOverview(e: React.FormEvent) {
    e.preventDefault();
    if (!project) return;
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const updated = await desktopApi.projects.update({
        id: project.id,
        title: title.trim(),
        projectType,
        status,
        genre: genre.trim(),
        writingLanguage: writingLanguage.trim(),
        targetMarket: targetMarket.trim(),
        scriptFormat,
        structureType,
        logline: logline.trim(),
        shortDescription: shortDescription.trim(),
      });
      setProject(updated);
      hydrateForm(updated);
      setNotice(dict.common.saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!project) return;
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const updated = await desktopApi.projects.update({
        id: project.id,
        settings: {
          paperSize,
          fontFamily,
          fontSizePt,
          lineHeight,
          margins: {
            topIn: marginTop,
            bottomIn: marginBottom,
            leftIn: marginLeft,
            rightIn: marginRight,
          },
          sceneNumberingRule,
          headingStyleRule,
          minutesPerPageEstimate,
          vietnameseFormatConfig: {
            sceneHeadingPrefixStyle: viHeadingPrefix,
            dialogueAlignment: viDialogueAlign,
            characterCueUppercase: true,
            showDirectorNotesElement: viDirectorNotes,
            customProductionNote: "",
          },
        },
      });
      setProject(updated);
      hydrateForm(updated);
      setNotice(dict.common.saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleCoverUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !project) return;
    setBusy(true);
    setError(null);
    try {
      const base64Data = await readFileAsBase64(file);
      const uploaded = await desktopApi.attachments.upload({
        fileName: file.name,
        mimeType: file.type,
        base64Data,
        projectId: project.id,
      });
      const updated = await desktopApi.projects.update({
        id: project.id,
        coverImageAttachmentId: uploaded.id,
      });
      setProject(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  async function handleRemoveCover() {
    if (!project || !project.coverImageAttachmentId) return;
    setBusy(true);
    try {
      await desktopApi.attachments.delete(project.coverImageAttachmentId);
      const updated = await desktopApi.projects.update({
        id: project.id,
        coverImageAttachmentId: null,
      });
      setProject(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleDuplicate() {
    if (!project) return;
    setBusy(true);
    try {
      const copy = await desktopApi.projects.duplicate(project.id);
      navigate(`/projects/${copy.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleArchive() {
    if (!project) return;
    setBusy(true);
    try {
      await desktopApi.projects.archive(project.id, !project.isArchived);
      await loadProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleMoveToTrash() {
    if (!project) return;
    setBusy(true);
    try {
      await desktopApi.projects.delete(project.id, false);
      navigate("/projects");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  async function handleCreateLinkedDoc(e: React.FormEvent) {
    e.preventDefault();
    if (!project || !newDocTitle.trim()) return;
    setBusy(true);
    try {
      const created = await desktopApi.documents.create({
        title: newDocTitle.trim(),
        docType: "synopsis",
        projectId: project.id,
      });
      setNewDocOpen(false);
      setNewDocTitle("");
      navigate(`/documents/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateScreenplay(e: React.FormEvent) {
    e.preventDefault();
    if (!project || !newScreenplayTitle.trim()) return;
    setBusy(true);
    try {
      const created = await desktopApi.screenplays.create({
        projectId: project.id,
        title: newScreenplayTitle.trim(),
        formatStandard: project.scriptFormat as ScriptFormat,
      });
      setNewScreenplayOpen(false);
      setNewScreenplayTitle("");
      navigate(`/projects/${project.id}/screenplay/${created.screenplay.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <AppShell pageTitle={dict.common.loading}>
        <div className="p-8 text-sm text-[var(--text-muted)]">
          {dict.common.loading}
        </div>
      </AppShell>
    );
  }

  if (!project) {
    return (
      <AppShell pageTitle={dict.errors.notFoundTitle}>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
          <p className="text-sm text-[var(--text-secondary)]">
            {error ?? dict.errors.notFoundDesc}
          </p>
          <Link to="/projects" className="mt-4 inline-block">
            <Button size="sm">{dict.common.back}</Button>
          </Link>
        </div>
      </AppShell>
    );
  }

  const primaryScreenplay = project.screenplays[0];
  const isEpisodic = isEpisodicProjectType(project.projectType);

  return (
    <AppShell
      pageTitle={project.title}
      pageSubtitle={`${dict.projects.types[project.projectType as keyof typeof dict.projects.types] ?? project.projectType} · ${dict.projects.statuses[project.status as keyof typeof dict.projects.statuses] ?? project.status}`}
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => setImportOpen(true)}
          >
            <Upload className="h-3.5 w-3.5" />
            {dict.exportImport.importTitle}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => setExportOpen(true)}
          >
            <Download className="h-3.5 w-3.5" />
            {dict.exportImport.exportTitle}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => void handleDuplicate()}
          >
            <Copy className="h-3.5 w-3.5" />
            {dict.common.duplicate}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => void handleToggleArchive()}
          >
            <Archive className="h-3.5 w-3.5" />
            {project.isArchived ? dict.common.restore : dict.common.archive}
          </Button>
          <Button
            size="sm"
            variant="danger"
            disabled={busy}
            onClick={() => setTrashOpen(true)}
          >
            <Trash2 className="h-3.5 w-3.5" />
            {dict.common.delete}
          </Button>
        </div>
      }
      contextPanelTitle={dict.projects.detail.metadataSummary}
      contextPanel={
        <div className="space-y-4 text-xs">
          {project.coverAssetUrl && (
            <img
              src={project.coverAssetUrl}
              alt={project.title}
              className="h-36 w-full rounded-lg border border-[var(--border-subtle)] object-cover"
            />
          )}
          <div className="space-y-1.5">
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">
                {dict.common.createdAt}
              </span>
              <span>{formatDateShort(project.createdAt, locale)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">
                {dict.common.updatedAt}
              </span>
              <span>{formatDateShort(project.updatedAt, locale)}</span>
            </div>
          </div>

          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
            <Link to={`/projects/${project.id}/story`} className="block">
              <Button size="sm" variant="secondary" className="w-full justify-start">
                <BookOpen className="h-3.5 w-3.5" />
                {dict.nav.storyDevelopment}
              </Button>
            </Link>
            <Link
              to={`/projects/${project.id}/story?tab=characters`}
              className="block"
            >
              <Button size="sm" variant="secondary" className="w-full justify-start">
                <Users className="h-3.5 w-3.5" />
                {dict.story.tabs.characters}
              </Button>
            </Link>
            <Link
              to={`/projects/${project.id}/story?tab=continuity`}
              className="block"
            >
              <Button size="sm" variant="secondary" className="w-full justify-start">
                <ShieldCheck className="h-3.5 w-3.5" />
                {dict.story.tabs.continuity}
              </Button>
            </Link>
            {isEpisodic && (
              <Link to={`/projects/${project.id}/series`} className="block">
                <Button size="sm" variant="secondary" className="w-full justify-start">
                  <Tv className="h-3.5 w-3.5" />
                  {dict.series.openSeriesHub}
                </Button>
              </Link>
            )}
            {primaryScreenplay && (
              <Link
                to={`/projects/${project.id}/screenplay/${primaryScreenplay.id}`}
                className="block"
              >
                <Button size="sm" className="w-full justify-start">
                  <Clapperboard className="h-3.5 w-3.5" />
                  {dict.editor.openEditor}
                </Button>
              </Link>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        {notice && (
          <div
            className="rounded-lg border px-4 py-2.5 text-sm"
            style={{
              borderColor: "var(--status-saved)",
              backgroundColor: "var(--status-saved-bg)",
              color: "var(--status-saved)",
            }}
          >
            {notice}
          </div>
        )}
        {error && (
          <div
            className="rounded-lg border px-4 py-2.5 text-sm"
            style={{
              borderColor: "var(--status-danger)",
              backgroundColor: "var(--status-danger-bg)",
              color: "var(--status-danger)",
            }}
          >
            {error}
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-2 border-b border-[var(--border-subtle)]">
          {(
            [
              ["overview", dict.projects.detail.overviewTab],
              ["format", dict.projects.detail.formatSettingsTab],
              ["documents", dict.projects.detail.documentsTab],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`cursor-pointer border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                tab === key
                  ? "border-[var(--accent-primary)] text-[var(--text-primary)]"
                  : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "overview" && (
          <div className="space-y-6">
            <form
              onSubmit={(e) => void handleSaveOverview(e)}
              className="space-y-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6"
            >
              {/* Cover Image */}
              <div className="flex flex-wrap items-center gap-4">
                {project.coverAssetUrl ? (
                  <img
                    src={project.coverAssetUrl}
                    alt={project.title}
                    className="h-24 w-36 rounded-lg border border-[var(--border-subtle)] object-cover"
                  />
                ) : (
                  <div className="flex h-24 w-36 items-center justify-center rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] text-xs text-[var(--text-muted)]">
                    <Layers className="h-5 w-5" />
                  </div>
                )}
                <div className="space-y-2">
                  <FieldLabel>{dict.projects.fields.coverImage}</FieldLabel>
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)]">
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>{dict.projects.detail.uploadCover}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="hidden"
                        onChange={(e) => void handleCoverUpload(e)}
                      />
                    </label>
                    {project.coverImageAttachmentId && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => void handleRemoveCover()}
                      >
                        {dict.projects.detail.removeCover}
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <FieldLabel required>{dict.projects.fields.title}</FieldLabel>
                  <TextInput
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                  />
                </div>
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
                    {PROJECT_STATUSES.map((s) => (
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
                  />
                </div>
                <div>
                  <FieldLabel>{dict.projects.fields.writingLanguage}</FieldLabel>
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
                  />
                </div>
                <div>
                  <FieldLabel>{dict.projects.fields.structureType}</FieldLabel>
                  <SelectInput
                    value={structureType}
                    onChange={(e) =>
                      setStructureType(e.target.value as StructureType)
                    }
                  >
                    {STRUCTURE_TYPES.map((st) => (
                      <option key={st} value={st}>
                        {dict.projects.structures[st]}
                      </option>
                    ))}
                  </SelectInput>
                </div>
              </div>

              <div>
                <FieldLabel>{dict.projects.fields.logline}</FieldLabel>
                <TextArea
                  rows={2}
                  value={logline}
                  onChange={(e) => setLogline(e.target.value)}
                />
              </div>

              <div>
                <FieldLabel>{dict.projects.fields.shortDescription}</FieldLabel>
                <TextArea
                  rows={3}
                  value={shortDescription}
                  onChange={(e) => setShortDescription(e.target.value)}
                />
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={busy}>
                  {dict.projects.detail.saveProjectChanges}
                </Button>
              </div>
            </form>

            {/* Screenplays / Seasons summary */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {isEpisodic
                    ? dict.projects.detail.seasonsHeading
                    : dict.projects.detail.screenplaysHeading}
                </h3>
                {!isEpisodic && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setNewScreenplayOpen(true)}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {dict.editor.newScreenplay}
                  </Button>
                )}
              </div>
              {isEpisodic ? (
                <div className="mt-3 space-y-2">
                  {project.seasons.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
                    >
                      <span className="font-medium">
                        {dict.projects.detail.seasonLabel} {s.seasonNumber}:{" "}
                        {s.title}
                      </span>
                      <Badge tone="neutral">{s.episodes.length} episodes</Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-3 space-y-2">
                  {project.screenplays.map((sp) => (
                    <div
                      key={sp.id}
                      className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
                    >
                      <div>
                        <div className="font-medium">{sp.title}</div>
                        <div className="text-xs text-[var(--text-muted)]">
                          {sp.pageCount} pages · {sp.sceneCount} scenes ·{" "}
                          {sp.wordCount} words
                        </div>
                      </div>
                      <Link to={`/projects/${project.id}/screenplay/${sp.id}`}>
                        <Button size="sm" variant="secondary">
                          {dict.editor.openEditor}
                        </Button>
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "format" && (
          <form
            onSubmit={(e) => void handleSaveSettings(e)}
            className="space-y-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel>{dict.projects.detail.paperSize}</FieldLabel>
                <SelectInput
                  value={paperSize}
                  onChange={(e) => setPaperSize(e.target.value as PaperSize)}
                >
                  {PAPER_SIZES.map((p) => (
                    <option key={p} value={p}>
                      {p === "us_letter" ? "US Letter (8.5×11 in)" : "A4"}
                    </option>
                  ))}
                </SelectInput>
              </div>
              <div>
                <FieldLabel>{dict.projects.detail.fontFamily}</FieldLabel>
                <SelectInput
                  value={fontFamily}
                  onChange={(e) => setFontFamily(e.target.value as FontFamily)}
                >
                  {FONT_FAMILIES.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </SelectInput>
              </div>
              <div>
                <FieldLabel>{dict.projects.detail.fontSizePt}</FieldLabel>
                <TextInput
                  type="number"
                  min={8}
                  max={24}
                  value={fontSizePt}
                  onChange={(e) => setFontSizePt(Number(e.target.value) || 12)}
                />
              </div>
              <div>
                <FieldLabel>{dict.projects.detail.lineHeight}</FieldLabel>
                <TextInput
                  type="number"
                  step="0.05"
                  min={0.8}
                  max={2.5}
                  value={lineHeight}
                  onChange={(e) => setLineHeight(Number(e.target.value) || 1)}
                />
              </div>
              <div>
                <FieldLabel>{dict.projects.detail.sceneNumberingRule}</FieldLabel>
                <SelectInput
                  value={sceneNumberingRule}
                  onChange={(e) =>
                    setSceneNumberingRule(e.target.value as SceneNumberingRule)
                  }
                >
                  {SCENE_NUMBERING_RULES.map((r) => (
                    <option key={r} value={r}>
                      {dict.projects.detail.sceneNumberingRules[r]}
                    </option>
                  ))}
                </SelectInput>
              </div>
              <div>
                <FieldLabel>{dict.projects.detail.headingStyleRule}</FieldLabel>
                <SelectInput
                  value={headingStyleRule}
                  onChange={(e) =>
                    setHeadingStyleRule(e.target.value as HeadingStyleRule)
                  }
                >
                  {HEADING_STYLE_RULES.map((r) => (
                    <option key={r} value={r}>
                      {dict.projects.detail.headingStyleRules[r]}
                    </option>
                  ))}
                </SelectInput>
              </div>
            </div>

            <div>
              <FieldLabel>{dict.projects.detail.marginsIn}</FieldLabel>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {dict.projects.detail.marginTop}
                  </span>
                  <TextInput
                    type="number"
                    step="0.05"
                    value={marginTop}
                    onChange={(e) => setMarginTop(Number(e.target.value) || 1)}
                  />
                </div>
                <div>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {dict.projects.detail.marginBottom}
                  </span>
                  <TextInput
                    type="number"
                    step="0.05"
                    value={marginBottom}
                    onChange={(e) =>
                      setMarginBottom(Number(e.target.value) || 1)
                    }
                  />
                </div>
                <div>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {dict.projects.detail.marginLeft}
                  </span>
                  <TextInput
                    type="number"
                    step="0.05"
                    value={marginLeft}
                    onChange={(e) => setMarginLeft(Number(e.target.value) || 1.5)}
                  />
                </div>
                <div>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {dict.projects.detail.marginRight}
                  </span>
                  <TextInput
                    type="number"
                    step="0.05"
                    value={marginRight}
                    onChange={(e) =>
                      setMarginRight(Number(e.target.value) || 1)
                    }
                  />
                </div>
              </div>
            </div>

            <div className="grid gap-4 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-2">
              <div>
                <FieldLabel>{dict.projects.detail.viHeadingPrefix}</FieldLabel>
                <SelectInput
                  value={viHeadingPrefix}
                  onChange={(e) =>
                    setViHeadingPrefix(
                      e.target.value as "noi_ngoai_vi" | "int_ext" | "custom"
                    )
                  }
                >
                  {(["noi_ngoai_vi", "int_ext", "custom"] as const).map((k) => (
                    <option key={k} value={k}>
                      {dict.projects.detail.viPrefixStyles[k]}
                    </option>
                  ))}
                </SelectInput>
              </div>
              <div>
                <FieldLabel>{dict.projects.detail.viDialogueAlign}</FieldLabel>
                <SelectInput
                  value={viDialogueAlign}
                  onChange={(e) =>
                    setViDialogueAlign(
                      e.target.value as "indented" | "left" | "tabular"
                    )
                  }
                >
                  {(["indented", "left", "tabular"] as const).map((k) => (
                    <option key={k} value={k}>
                      {dict.projects.detail.viDialogueAlignments[k]}
                    </option>
                  ))}
                </SelectInput>
              </div>
              <label className="flex items-center gap-2 text-sm text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={viDirectorNotes}
                  onChange={(e) => setViDirectorNotes(e.target.checked)}
                />
                <span>{dict.projects.detail.viDirectorNotes}</span>
              </label>
              <div>
                <FieldLabel hint={dict.projects.detail.runtimeDisclaimer}>
                  {dict.projects.detail.minutesPerPage}
                </FieldLabel>
                <TextInput
                  type="number"
                  step="0.1"
                  value={minutesPerPageEstimate}
                  onChange={(e) =>
                    setMinutesPerPageEstimate(Number(e.target.value) || 1)
                  }
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={busy}>
                {dict.projects.detail.saveFormatSettings}
              </Button>
            </div>
          </form>
        )}

        {tab === "documents" && (
          <div className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                {dict.projects.detail.projectDocuments}
              </h3>
              <Button size="sm" onClick={() => setNewDocOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                {dict.projects.detail.newDocumentInProject}
              </Button>
            </div>

            {project.documents.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">
                {dict.dashboard.noDocumentsYet}
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {project.documents.map((doc) => (
                  <Link
                    key={doc.id}
                    to={`/documents/${doc.id}`}
                    className="flex items-center justify-between py-2.5 hover:text-[var(--accent-primary)]"
                  >
                    <div className="flex items-center gap-2.5">
                      <FileText className="h-4 w-4 text-[var(--text-muted)]" />
                      <div>
                        <div className="text-sm font-medium">{doc.title}</div>
                        <div className="text-xs text-[var(--text-muted)]">
                          {dict.documents.types[
                            doc.docType as keyof typeof dict.documents.types
                          ] ?? doc.docType}{" "}
                          · v{doc.currentRevision}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs text-[var(--text-muted)]">
                      {formatDateShort(doc.updatedAt, locale)}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <Modal
        open={newScreenplayOpen}
        title={dict.editor.newScreenplay}
        onClose={() => setNewScreenplayOpen(false)}
      >
        <form
          onSubmit={(e) => void handleCreateScreenplay(e)}
          className="space-y-4"
        >
          <div>
            <FieldLabel required>{dict.editor.newScreenplayTitle}</FieldLabel>
            <TextInput
              value={newScreenplayTitle}
              onChange={(e) => setNewScreenplayTitle(e.target.value)}
              placeholder={dict.editor.screenplayTitlePlaceholder}
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setNewScreenplayOpen(false)}
            >
              {dict.common.cancel}
            </Button>
            <Button
              type="submit"
              disabled={busy || !newScreenplayTitle.trim()}
            >
              {dict.common.create}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={newDocOpen}
        title={dict.documents.newDocument}
        onClose={() => setNewDocOpen(false)}
      >
        <form onSubmit={(e) => void handleCreateLinkedDoc(e)} className="space-y-4">
          <div>
            <FieldLabel required>{dict.documents.docTitle}</FieldLabel>
            <TextInput
              value={newDocTitle}
              onChange={(e) => setNewDocTitle(e.target.value)}
              placeholder={dict.documents.docTitlePlaceholder}
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setNewDocOpen(false)}
            >
              {dict.common.cancel}
            </Button>
            <Button type="submit" disabled={busy || !newDocTitle.trim()}>
              {dict.common.create}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={trashOpen}
        title={dict.projects.detail.confirmTrashTitle}
        message={dict.projects.detail.confirmTrashMessage}
        confirmLabel={dict.common.delete}
        cancelLabel={dict.common.cancel}
        danger
        busy={busy}
        onConfirm={() => void handleMoveToTrash()}
        onCancel={() => setTrashOpen(false)}
      />

      <ExportModal
        open={exportOpen}
        projectId={project.id}
        screenplayId={primaryScreenplay?.id}
        defaultScope={primaryScreenplay ? "screenplay" : "project"}
        onClose={() => setExportOpen(false)}
      />

      <ImportScreenplayModal
        open={importOpen}
        projectId={project.id}
        currentScreenplayId={primaryScreenplay?.id}
        onClose={() => setImportOpen(false)}
      />
    </AppShell>
  );
}
