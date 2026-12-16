import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRightCircle,
  Lightbulb,
  Plus,
  Search,
  Star,
  Trash2,
} from "lucide-react";
import type { IdeaDto } from "@shared/contracts/story.contract";
import {
  PROJECT_TYPES,
  SCRIPT_FORMATS,
  type ProjectType,
  type ScriptFormat,
} from "@shared/domain/enums";
import { formatDateShort } from "@shared/utils/format";
import { desktopApi } from "@renderer/api/client";
import { AppShell } from "@renderer/components/layout/AppShell";
import { Badge } from "@renderer/components/ui/Badge";
import { Button } from "@renderer/components/ui/Button";
import { EmptyState } from "@renderer/components/ui/EmptyState";
import {
  FieldLabel,
  SelectInput,
  TextArea,
  TextInput,
} from "@renderer/components/ui/FormFields";
import { ConfirmDialog, Modal } from "@renderer/components/ui/Modal";
import { useI18n } from "@renderer/providers/I18nProvider";

export function IdeaBankPage() {
  const { dict, locale } = useI18n();
  const navigate = useNavigate();

  const [ideas, setIdeas] = useState<IdeaDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [favoriteOnly, setFavoriteOnly] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<IdeaDto | null>(null);
  const [title, setTitle] = useState("");
  const [coreConcept, setCoreConcept] = useState("");
  const [inspiration, setInspiration] = useState("");
  const [genre, setGenre] = useState("");
  const [theme, setTheme] = useState("");
  const [category, setCategory] = useState("general");
  const [notes, setNotes] = useState("");

  const [convertTarget, setConvertTarget] = useState<IdeaDto | null>(null);
  const [convertType, setConvertType] = useState<ProjectType>("feature_film");
  const [convertFormat, setConvertFormat] =
    useState<ScriptFormat>("international");

  const [deleteTarget, setDeleteTarget] = useState<IdeaDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadIdeas = useCallback(async () => {
    setLoading(true);
    try {
      const list = await desktopApi.ideas.list({
        q: q || undefined,
        favoriteOnly,
      });
      setIdeas(list);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [q, favoriteOnly]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadIdeas();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadIdeas]);

  function openCreate() {
    setEditing(null);
    setTitle("");
    setCoreConcept("");
    setInspiration("");
    setGenre("");
    setTheme("");
    setCategory("general");
    setNotes("");
    setModalOpen(true);
  }

  function openEdit(idea: IdeaDto) {
    setEditing(idea);
    setTitle(idea.title);
    setCoreConcept(idea.coreConcept);
    setInspiration(idea.inspiration);
    setGenre(idea.genre);
    setTheme(idea.theme);
    setCategory(idea.category);
    setNotes(idea.notes);
    setModalOpen(true);
  }

  async function handleSaveIdea(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      if (editing) {
        await desktopApi.ideas.update({
          id: editing.id,
          title: title.trim(),
          coreConcept,
          inspiration,
          genre,
          theme,
          category,
          notes,
        });
      } else {
        await desktopApi.ideas.create({
          title: title.trim(),
          coreConcept,
          inspiration,
          genre,
          theme,
          category,
          notes,
        });
      }
      setModalOpen(false);
      await loadIdeas();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleFavorite(idea: IdeaDto) {
    setBusy(true);
    try {
      await desktopApi.ideas.update({
        id: idea.id,
        isFavorite: !idea.isFavorite,
      });
      await loadIdeas();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleConvert(e: React.FormEvent) {
    e.preventDefault();
    if (!convertTarget) return;
    setBusy(true);
    try {
      const res = await desktopApi.ideas.convert({
        id: convertTarget.id,
        projectType: convertType,
        scriptFormat: convertFormat,
      });
      setConvertTarget(null);
      navigate(`/projects/${res.project.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await desktopApi.ideas.delete(deleteTarget.id);
      setDeleteTarget(null);
      await loadIdeas();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell
      pageTitle={dict.story.ideas.title}
      pageSubtitle={dict.story.ideas.subtitle}
      headerActions={
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-3.5 w-3.5" />
          {dict.story.ideas.newIdea}
        </Button>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <TextInput
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={dict.story.ideas.searchPlaceholder}
              className="pl-8"
            />
          </div>
          <Button
            size="sm"
            variant={favoriteOnly ? "primary" : "secondary"}
            onClick={() => setFavoriteOnly((v) => !v)}
          >
            <Star className="h-3.5 w-3.5" />
            {dict.story.ideas.favoritesOnly}
          </Button>
        </div>

        {error && (
          <div
            className="rounded-lg border p-3 text-sm"
            style={{
              borderColor: "var(--status-danger)",
              backgroundColor: "var(--status-danger-bg)",
              color: "var(--status-danger)",
            }}
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-muted)]">
            {dict.common.loading}
          </div>
        ) : ideas.length === 0 ? (
          <EmptyState
            icon={<Lightbulb className="h-6 w-6" />}
            title={dict.story.ideas.emptyTitle}
            description={dict.story.ideas.emptyDesc}
            action={
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" />
                {dict.story.ideas.newIdea}
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {ideas.map((idea) => (
              <div
                key={idea.id}
                className="flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone="neutral">{idea.category}</Badge>
                      {idea.genre && <Badge tone="accent">{idea.genre}</Badge>}
                      {idea.convertedProjectId && (
                        <Badge tone="saved">
                          {dict.story.ideas.convertedBadge}
                        </Badge>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleToggleFavorite(idea)}
                      className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:text-[var(--status-warning)]"
                    >
                      <Star
                        className={`h-4 w-4 ${
                          idea.isFavorite
                            ? "fill-[var(--status-warning)] text-[var(--status-warning)]"
                            : ""
                        }`}
                      />
                    </button>
                  </div>

                  <h3 className="mt-2 text-base font-semibold text-[var(--text-primary)]">
                    {idea.title}
                  </h3>
                  {idea.coreConcept && (
                    <p className="mt-1.5 line-clamp-3 text-xs text-[var(--text-secondary)]">
                      {idea.coreConcept}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {formatDateShort(idea.updatedAt, locale)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => openEdit(idea)}
                    >
                      {dict.common.edit}
                    </Button>
                    {idea.convertedProjectId ? (
                      <Link to={`/projects/${idea.convertedProjectId}`}>
                        <Button size="sm" variant="primary">
                          {dict.story.ideas.openConvertedProject}
                        </Button>
                      </Link>
                    ) : (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => setConvertTarget(idea)}
                      >
                        <ArrowRightCircle className="h-3.5 w-3.5" />
                        {dict.story.ideas.convertToProject}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDeleteTarget(idea)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        title={editing ? dict.common.edit : dict.story.ideas.newIdea}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={(e) => void handleSaveIdea(e)} className="space-y-4">
          <div>
            <FieldLabel required>{dict.story.ideas.ideaTitle}</FieldLabel>
            <TextInput
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <FieldLabel>{dict.story.ideas.genre}</FieldLabel>
              <TextInput
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
              />
            </div>
            <div>
              <FieldLabel>{dict.story.ideas.theme}</FieldLabel>
              <TextInput
                value={theme}
                onChange={(e) => setTheme(e.target.value)}
              />
            </div>
            <div>
              <FieldLabel>{dict.story.ideas.category}</FieldLabel>
              <TextInput
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </div>
          </div>
          <div>
            <FieldLabel>{dict.story.ideas.coreConcept}</FieldLabel>
            <TextArea
              rows={3}
              value={coreConcept}
              onChange={(e) => setCoreConcept(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel>{dict.story.ideas.inspiration}</FieldLabel>
            <TextInput
              value={inspiration}
              onChange={(e) => setInspiration(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel>{dict.story.ideas.notes}</FieldLabel>
            <TextArea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setModalOpen(false)}
            >
              {dict.common.cancel}
            </Button>
            <Button type="submit" disabled={busy || !title.trim()}>
              {dict.common.save}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(convertTarget)}
        title={dict.story.ideas.convertConfirmTitle}
        onClose={() => setConvertTarget(null)}
      >
        <form onSubmit={(e) => void handleConvert(e)} className="space-y-4">
          <p className="text-sm text-[var(--text-secondary)]">
            {dict.story.ideas.convertConfirmMessage}
          </p>
          <div>
            <FieldLabel>{dict.projects.fields.projectType}</FieldLabel>
            <SelectInput
              value={convertType}
              onChange={(e) => setConvertType(e.target.value as ProjectType)}
            >
              {PROJECT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {dict.projects.types[t]}
                </option>
              ))}
            </SelectInput>
          </div>
          <div>
            <FieldLabel>{dict.projects.fields.scriptFormat}</FieldLabel>
            <SelectInput
              value={convertFormat}
              onChange={(e) => setConvertFormat(e.target.value as ScriptFormat)}
            >
              {SCRIPT_FORMATS.map((f) => (
                <option key={f} value={f}>
                  {dict.projects.formats[f]}
                </option>
              ))}
            </SelectInput>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setConvertTarget(null)}
            >
              {dict.common.cancel}
            </Button>
            <Button type="submit" disabled={busy}>
              {dict.story.ideas.convertToProject}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={dict.common.delete}
        message={deleteTarget?.title ?? ""}
        confirmLabel={dict.common.delete}
        cancelLabel={dict.common.cancel}
        danger
        busy={busy}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppShell>
  );
}
