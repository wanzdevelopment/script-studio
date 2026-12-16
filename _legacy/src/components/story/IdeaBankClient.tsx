"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Edit3,
  FolderPlus,
  ImagePlus,
  Lightbulb,
  Plus,
  Search,
  Star,
  Trash2,
} from "lucide-react";
import {
  AppShell,
  type AppShellUser,
  type AppShellWorkspace,
} from "@/components/layout/AppShell";
import { useI18n } from "@/components/providers/I18nProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, Select, Textarea } from "@/components/ui/FormFields";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { PROJECT_TYPES, type ProjectType } from "@/lib/domain/enums";
import { formatDateShort } from "@/lib/format";

interface IdeaItem {
  id: string;
  title: string;
  coreConcept: string;
  inspiration: string;
  genre: string;
  theme: string;
  category: string;
  notes: string;
  isFavorite: boolean;
  referenceAttachmentId: string | null;
  convertedProjectId: string | null;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export function IdeaBankClient({
  user,
  workspace,
}: {
  user: AppShellUser;
  workspace: AppShellWorkspace;
}) {
  const { dict, locale } = useI18n();
  const router = useRouter();

  const [ideas, setIdeas] = useState<IdeaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [tagFilter, setTagFilter] = useState("all");

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<IdeaItem | null>(null);
  const [title, setTitle] = useState("");
  const [coreConcept, setCoreConcept] = useState("");
  const [inspiration, setInspiration] = useState("");
  const [genre, setGenre] = useState("");
  const [theme, setTheme] = useState("");
  const [category, setCategory] = useState("general");
  const [notes, setNotes] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [refAttId, setRefAttId] = useState<string | null>(null);
  const [uploadingRef, setUploadingRef] = useState(false);
  const [saving, setSaving] = useState(false);

  // Convert modal
  const [convertTarget, setConvertTarget] = useState<IdeaItem | null>(null);
  const [convertType, setConvertType] = useState<ProjectType>("feature_film");
  const [converting, setConverting] = useState(false);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<IdeaItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadIdeas = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (favoritesOnly) params.set("favorite", "true");
      if (categoryFilter !== "all") params.set("category", categoryFilter);
      if (tagFilter !== "all") params.set("tag", tagFilter);

      const res = await fetch(`/api/ideas?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setIdeas(data.ideas || []);
      }
    } finally {
      setLoading(false);
    }
  }, [query, favoritesOnly, categoryFilter, tagFilter]);

  useEffect(() => {
    const t = setTimeout(loadIdeas, 180);
    return () => clearTimeout(t);
  }, [loadIdeas]);

  const allCategories = useMemo(() => {
    const s = new Set<string>(["general", "character", "world", "scene", "series"]);
    ideas.forEach((i) => {
      if (i.category) s.add(i.category);
    });
    return Array.from(s).sort();
  }, [ideas]);

  const allTags = useMemo(() => {
    const s = new Set<string>();
    ideas.forEach((i) => i.tags.forEach((t) => s.add(t)));
    return Array.from(s).sort();
  }, [ideas]);

  function openNewModal() {
    setEditing(null);
    setTitle("");
    setCoreConcept("");
    setInspiration("");
    setGenre("");
    setTheme("");
    setCategory("general");
    setNotes("");
    setTagsText("");
    setRefAttId(null);
    setModalOpen(true);
  }

  function openEditModal(item: IdeaItem) {
    setEditing(item);
    setTitle(item.title);
    setCoreConcept(item.coreConcept);
    setInspiration(item.inspiration);
    setGenre(item.genre);
    setTheme(item.theme);
    setCategory(item.category || "general");
    setNotes(item.notes);
    setTagsText(item.tags.join(", "));
    setRefAttId(item.referenceAttachmentId);
    setModalOpen(true);
  }

  async function handleSaveIdea(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    const parsedTags = tagsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      if (editing) {
        const res = await fetch(`/api/ideas/${editing.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim(),
            coreConcept,
            inspiration,
            genre: genre.trim(),
            theme: theme.trim(),
            category: category.trim() || "general",
            notes,
            tags: parsedTags,
            referenceAttachmentId: refAttId,
          }),
        });
        if (res.ok) {
          setModalOpen(false);
          await loadIdeas();
        }
      } else {
        const res = await fetch("/api/ideas", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim(),
            coreConcept,
            inspiration,
            genre: genre.trim(),
            theme: theme.trim(),
            category: category.trim() || "general",
            notes,
            tags: parsedTags,
          }),
        });
        if (res.ok) {
          const { idea: created } = await res.json();
          if (refAttId) {
            await fetch(`/api/ideas/${created.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ referenceAttachmentId: refAttId }),
            });
          }
          setModalOpen(false);
          await loadIdeas();
        }
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleUploadRefImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingRef(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      if (editing) fd.append("ideaId", editing.id);
      const res = await fetch("/api/attachments", { method: "POST", body: fd });
      if (res.ok) {
        const { attachment } = await res.json();
        setRefAttId(attachment.id);
      }
    } finally {
      setUploadingRef(false);
    }
  }

  async function toggleFavorite(item: IdeaItem) {
    const res = await fetch(`/api/ideas/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isFavorite: !item.isFavorite }),
    });
    if (res.ok) {
      await loadIdeas();
    }
  }

  async function handleConvertConfirmed() {
    if (!convertTarget) return;
    setConverting(true);
    try {
      const res = await fetch(`/api/ideas/${convertTarget.id}/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectType: convertType }),
      });
      if (res.ok) {
        const { project } = await res.json();
        setConvertTarget(null);
        router.push(`/projects/${project.id}`);
      }
    } finally {
      setConverting(false);
    }
  }

  async function handleDeleteConfirmed() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/ideas/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setDeleteTarget(null);
        await loadIdeas();
      }
    } finally {
      setDeleting(false);
    }
  }

  return (
    <AppShell
      user={user}
      workspace={workspace}
      pageTitle={dict.story.ideas.title}
      pageSubtitle={dict.story.ideas.subtitle}
      headerActions={
        <Button variant="primary" size="sm" onClick={openNewModal}>
          <Plus className="h-3.5 w-3.5" />
          {dict.story.ideas.newIdea}
        </Button>
      }
    >
      {/* Filters */}
      <div className="mb-5 grid gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 md:grid-cols-12">
        <div className="relative md:col-span-5">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={dict.story.ideas.searchPlaceholder}
            className="h-9 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        <div className="md:col-span-2">
          <Select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="all">{dict.story.ideas.allCategories}</option>
            {allCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </div>

        <div className="md:col-span-2">
          <Select
            value={tagFilter}
            onChange={(e) => setTagFilter(e.target.value)}
          >
            <option value="all">{dict.story.ideas.allTags}</option>
            {allTags.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex items-center md:col-span-3">
          <button
            type="button"
            onClick={() => setFavoritesOnly((v) => !v)}
            className={`inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border px-3 text-xs font-medium cursor-pointer ${
              favoritesOnly
                ? "border-[var(--status-warning)] bg-[var(--status-warning-bg)] text-[var(--status-warning)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
            }`}
          >
            <Star
              className={`h-3.5 w-3.5 ${favoritesOnly ? "fill-current" : ""}`}
            />
            {dict.story.ideas.favoritesOnly}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="text-sm text-[var(--text-muted)]">
          {dict.common.loading}
        </div>
      ) : ideas.length === 0 ? (
        <EmptyState
          icon={<Lightbulb className="h-8 w-8" />}
          title={dict.story.ideas.emptyTitle}
          description={dict.story.ideas.emptyDesc}
          action={
            <Button variant="primary" onClick={openNewModal}>
              <Plus className="h-4 w-4" />
              {dict.story.ideas.newIdea}
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ideas.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
            >
              <div>
                {item.referenceAttachmentId && (
                  <img
                    src={`/api/attachments/${item.referenceAttachmentId}`}
                    alt={item.title}
                    className="h-32 w-full object-cover border-b border-[var(--border-subtle)]"
                  />
                )}
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      {item.title}
                    </h3>
                    <button
                      type="button"
                      onClick={() => toggleFavorite(item)}
                      className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--status-warning)] cursor-pointer"
                    >
                      <Star
                        className={`h-4 w-4 ${
                          item.isFavorite
                            ? "fill-[var(--status-warning)] text-[var(--status-warning)]"
                            : ""
                        }`}
                      />
                    </button>
                  </div>

                  <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] text-[var(--text-muted)]">
                    <Badge>{item.category}</Badge>
                    {item.genre && <Badge tone="accent">{item.genre}</Badge>}
                    {item.convertedProjectId && (
                      <Badge tone="saved">{dict.story.ideas.convertedBadge}</Badge>
                    )}
                  </div>

                  {item.coreConcept && (
                    <p className="mt-2.5 line-clamp-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {item.coreConcept}
                    </p>
                  )}

                  {item.tags.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {item.tags.map((t) => (
                        <span
                          key={t}
                          className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]"
                        >
                          #{t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 px-4 py-2.5">
                <div className="mb-2 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                  <span>{formatDateShort(item.createdAt, locale)}</span>
                  {item.theme && (
                    <span className="truncate max-w-36">{item.theme}</span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-1">
                  {item.convertedProjectId ? (
                    <Link href={`/projects/${item.convertedProjectId}`}>
                      <Button size="sm" variant="secondary">
                        {dict.story.ideas.openConvertedProject}
                        <ArrowRight className="h-3 w-3" />
                      </Button>
                    </Link>
                  ) : (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => setConvertTarget(item)}
                    >
                      <FolderPlus className="h-3.5 w-3.5" />
                      {dict.story.ideas.convertToProject}
                    </Button>
                  )}

                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => openEditModal(item)}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDeleteTarget(item)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-[var(--status-danger)]" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create/Edit Idea Modal */}
      <Modal
        open={modalOpen}
        title={editing ? dict.common.edit : dict.story.ideas.newIdea}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveIdea} className="space-y-3.5">
          <Input
            label={dict.story.ideas.ideaTitle}
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Textarea
            label={dict.story.ideas.coreConcept}
            rows={3}
            value={coreConcept}
            onChange={(e) => setCoreConcept(e.target.value)}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label={dict.story.ideas.genre}
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
            />
            <Input
              label={dict.story.ideas.theme}
              value={theme}
              onChange={(e) => setTheme(e.target.value)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label={dict.story.ideas.category}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            />
            <Input
              label={dict.story.ideas.inspiration}
              value={inspiration}
              onChange={(e) => setInspiration(e.target.value)}
            />
          </div>
          <Input
            label={dict.story.ideas.tagsPlaceholder}
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
          />
          <Textarea
            label={dict.story.ideas.notes}
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <div className="flex items-center justify-between gap-3 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 text-xs">
            <span>{dict.story.ideas.referenceImage}</span>
            <div className="flex items-center gap-2">
              {refAttId && (
                <a
                  href={`/api/attachments/${refAttId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[var(--accent-primary)] hover:underline"
                >
                  {dict.common.open}
                </a>
              )}
              <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 hover:bg-[var(--bg-muted)]">
                <ImagePlus className="h-3.5 w-3.5" />
                {uploadingRef ? dict.common.loading : dict.common.upload}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleUploadRefImage}
                  disabled={uploadingRef}
                />
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setModalOpen(false)}
            >
              {dict.common.cancel}
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? dict.common.saving : dict.common.save}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Convert Idea to Project Modal */}
      <Modal
        open={Boolean(convertTarget)}
        title={dict.story.ideas.convertConfirmTitle}
        onClose={() => setConvertTarget(null)}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            {dict.story.ideas.convertConfirmMessage}
          </p>
          <Select
            label={dict.projects.fields.projectType}
            value={convertType}
            onChange={(e) => setConvertType(e.target.value as ProjectType)}
          >
            {PROJECT_TYPES.map((t) => (
              <option key={t} value={t}>
                {dict.projects.types[t]}
              </option>
            ))}
          </Select>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setConvertTarget(null)}
              disabled={converting}
            >
              {dict.common.cancel}
            </Button>
            <Button
              variant="primary"
              onClick={handleConvertConfirmed}
              disabled={converting}
            >
              {converting
                ? dict.common.saving
                : dict.story.ideas.convertToProject}
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={dict.common.delete}
        message={`${deleteTarget?.title ?? ""}`}
        confirmLabel={dict.common.delete}
        cancelLabel={dict.common.cancel}
        danger
        busy={deleting}
        onConfirm={handleDeleteConfirmed}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppShell>
  );
}
