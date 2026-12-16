"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Archive,
  Copy,
  Edit3,
  Film,
  LayoutGrid,
  List,
  Plus,
  Search,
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
import type { Dictionary } from "@/i18n";
import { PROJECT_STATUSES, PROJECT_TYPES } from "@/lib/domain/enums";
import { formatDateShort, formatDateTime } from "@/lib/format";

interface ProjectItem {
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
  coverImageAttachmentId: string | null;
  createdAt: string;
  updatedAt: string;
  _count: {
    documents: number;
    screenplays: number;
    seasons: number;
  };
}

export function ProjectsListClient({
  user,
  workspace,
}: {
  user: AppShellUser;
  workspace: AppShellWorkspace;
}) {
  const { dict, locale } = useI18n();
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("updated_desc");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  const [editingProject, setEditingProject] = useState<ProjectItem | null>(
    null
  );
  const [editTitle, setEditTitle] = useState("");
  const [editGenre, setEditGenre] = useState("");
  const [editStatus, setEditStatus] = useState("idea");
  const [editLogline, setEditLogline] = useState("");
  const [editSaving, setEditSaving] = useState(false);

  const [confirmTrash, setConfirmTrash] = useState<ProjectItem | null>(null);
  const [confirmArchive, setConfirmArchive] = useState<ProjectItem | null>(
    null
  );
  const [actionBusy, setActionBusy] = useState(false);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (typeFilter !== "all") params.set("projectType", typeFilter);
      if (statusFilter !== "all") params.set("status", statusFilter);
      params.set("sort", sortBy);
      const res = await fetch(`/api/projects?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setProjects(data.projects || []);
      }
    } finally {
      setLoading(false);
    }
  }, [query, typeFilter, statusFilter, sortBy]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadProjects();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadProjects]);

  function openEditModal(p: ProjectItem) {
    setEditingProject(p);
    setEditTitle(p.title);
    setEditGenre(p.genre);
    setEditStatus(p.status);
    setEditLogline(p.logline);
  }

  async function saveEditModal(e: React.FormEvent) {
    e.preventDefault();
    if (!editingProject || !editTitle.trim()) return;
    setEditSaving(true);
    try {
      const res = await fetch(`/api/projects/${editingProject.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle.trim(),
          genre: editGenre.trim(),
          status: editStatus,
          logline: editLogline.trim(),
        }),
      });
      if (res.ok) {
        setEditingProject(null);
        await loadProjects();
      }
    } finally {
      setEditSaving(false);
    }
  }

  async function handleDuplicate(p: ProjectItem) {
    setActionBusy(true);
    try {
      const res = await fetch(`/api/projects/${p.id}/duplicate`, {
        method: "POST",
      });
      if (res.ok) {
        await loadProjects();
      }
    } finally {
      setActionBusy(false);
    }
  }

  async function handleArchiveConfirmed() {
    if (!confirmArchive) return;
    setActionBusy(true);
    try {
      const res = await fetch(`/api/projects/${confirmArchive.id}/archive`, {
        method: "POST",
      });
      if (res.ok) {
        setConfirmArchive(null);
        await loadProjects();
      }
    } finally {
      setActionBusy(false);
    }
  }

  async function handleTrashConfirmed() {
    if (!confirmTrash) return;
    setActionBusy(true);
    try {
      const res = await fetch(`/api/projects/${confirmTrash.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setConfirmTrash(null);
        await loadProjects();
      }
    } finally {
      setActionBusy(false);
    }
  }

  function statusTone(
    status: string
  ): "neutral" | "accent" | "saved" | "warning" {
    if (status === "completed") return "saved";
    if (status === "drafting" || status === "revising") return "accent";
    if (status === "in_development") return "warning";
    return "neutral";
  }

  return (
    <AppShell
      user={user}
      workspace={workspace}
      pageTitle={dict.projects.title}
      pageSubtitle={dict.projects.subtitle}
      headerActions={
        <Link href="/projects/new">
          <Button variant="primary" size="sm">
            <Plus className="h-3.5 w-3.5" />
            {dict.nav.newProject}
          </Button>
        </Link>
      }
    >
      {/* Search & Filter Toolbar */}
      <div className="mb-5 grid gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 md:grid-cols-12">
        <div className="relative md:col-span-5">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={dict.projects.searchPlaceholder}
            className="h-9 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        <div className="md:col-span-2">
          <Select
            aria-label={dict.projects.filterByType}
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="all">
              {dict.projects.filterByType}: {dict.common.all}
            </option>
            {PROJECT_TYPES.map((t) => (
              <option key={t} value={t}>
                {dict.projects.types[t]}
              </option>
            ))}
          </Select>
        </div>

        <div className="md:col-span-2">
          <Select
            aria-label={dict.projects.filterByStatus}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">
              {dict.projects.filterByStatus}: {dict.common.all}
            </option>
            {PROJECT_STATUSES.filter((s) => s !== "archived").map((s) => (
              <option key={s} value={s}>
                {dict.projects.statuses[s]}
              </option>
            ))}
          </Select>
        </div>

        <div className="md:col-span-2">
          <Select
            aria-label={dict.projects.sortBy}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="updated_desc">{dict.projects.sortUpdatedDesc}</option>
            <option value="created_desc">{dict.projects.sortCreatedDesc}</option>
            <option value="title_asc">{dict.projects.sortTitleAsc}</option>
          </Select>
        </div>

        <div className="flex items-center justify-end gap-1 md:col-span-1">
          <button
            type="button"
            onClick={() => setViewMode("grid")}
            title={dict.projects.gridView}
            className={`rounded p-2 cursor-pointer ${
              viewMode === "grid"
                ? "bg-[var(--bg-muted)] text-[var(--text-primary)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode("list")}
            title={dict.projects.listView}
            className={`rounded p-2 cursor-pointer ${
              viewMode === "list"
                ? "bg-[var(--bg-muted)] text-[var(--text-primary)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            <List className="h-4 w-4" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="text-sm text-[var(--text-muted)]">
          {dict.common.loading}
        </div>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={<Film className="h-8 w-8" />}
          title={dict.projects.emptyTitle}
          description={dict.projects.emptyDesc}
          action={
            <Link href="/projects/new">
              <Button variant="primary">
                <Plus className="h-4 w-4" />
                {dict.nav.newProject}
              </Button>
            </Link>
          }
        />
      ) : viewMode === "grid" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => {
            const typeLabel =
              dict.projects.types[
                p.projectType as keyof Dictionary["projects"]["types"]
              ] || p.projectType;
            const statusLabel =
              dict.projects.statuses[
                p.status as keyof Dictionary["projects"]["statuses"]
              ] || p.status;

            return (
              <div
                key={p.id}
                className="flex flex-col justify-between rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
              >
                <div>
                  {p.coverImageAttachmentId && (
                    <Link href={`/projects/${p.id}`} className="block">
                      <img
                        src={`/api/attachments/${p.coverImageAttachmentId}`}
                        alt={p.title}
                        className="h-32 w-full object-cover border-b border-[var(--border-subtle)]"
                      />
                    </Link>
                  )}
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/projects/${p.id}`}
                        className="text-base font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)] transition-colors line-clamp-1"
                      >
                        {p.title}
                      </Link>
                      <Badge tone={statusTone(p.status)}>{statusLabel}</Badge>
                    </div>
                    <div className="mt-1 text-xs text-[var(--text-secondary)]">
                      {typeLabel}
                      {p.genre ? ` · ${p.genre}` : ""}
                    </div>
                    {p.logline && (
                      <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {p.logline}
                      </p>
                    )}
                  </div>
                </div>

                <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 px-4 py-2.5">
                  <div className="mb-2 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                    <span>
                      {dict.common.createdAt}:{" "}
                      {formatDateShort(p.createdAt, locale)}
                    </span>
                    <span>
                      {dict.common.updatedAt}:{" "}
                      {formatDateShort(p.updatedAt, locale)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <Link href={`/projects/${p.id}`}>
                      <Button variant="secondary" size="sm">
                        {dict.common.open}
                      </Button>
                    </Link>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        title={dict.common.edit}
                        onClick={() => openEditModal(p)}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        title={dict.common.duplicate}
                        disabled={actionBusy}
                        onClick={() => handleDuplicate(p)}
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        title={dict.common.archive}
                        onClick={() => setConfirmArchive(p)}
                      >
                        <Archive className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        title={dict.common.delete}
                        onClick={() => setConfirmTrash(p)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-[var(--status-danger)]" />
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-subtle)] rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          {projects.map((p) => {
            const typeLabel =
              dict.projects.types[
                p.projectType as keyof Dictionary["projects"]["types"]
              ] || p.projectType;
            const statusLabel =
              dict.projects.statuses[
                p.status as keyof Dictionary["projects"]["statuses"]
              ] || p.status;
            return (
              <div
                key={p.id}
                className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/projects/${p.id}`}
                      className="truncate text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
                    >
                      {p.title}
                    </Link>
                    <Badge tone={statusTone(p.status)}>{statusLabel}</Badge>
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    {typeLabel}
                    {p.genre ? ` · ${p.genre}` : ""}
                    {` · ${dict.common.updatedAt}: ${formatDateTime(p.updatedAt, locale)}`}
                  </div>
                  {p.logline && (
                    <p className="mt-1 line-clamp-1 text-xs text-[var(--text-muted)]">
                      {p.logline}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <Link href={`/projects/${p.id}`}>
                    <Button variant="secondary" size="sm">
                      {dict.common.open}
                    </Button>
                  </Link>
                  <Button
                    variant="ghost"
                    size="sm"
                    title={dict.common.edit}
                    onClick={() => openEditModal(p)}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    title={dict.common.duplicate}
                    disabled={actionBusy}
                    onClick={() => handleDuplicate(p)}
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    title={dict.common.archive}
                    onClick={() => setConfirmArchive(p)}
                  >
                    <Archive className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    title={dict.common.delete}
                    onClick={() => setConfirmTrash(p)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[var(--status-danger)]" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Quick Edit Metadata Modal */}
      <Modal
        open={Boolean(editingProject)}
        title={dict.common.edit}
        onClose={() => setEditingProject(null)}
      >
        <form onSubmit={saveEditModal} className="space-y-3.5">
          <Input
            label={dict.projects.fields.title}
            required
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label={dict.projects.fields.genre}
              value={editGenre}
              onChange={(e) => setEditGenre(e.target.value)}
            />
            <Select
              label={dict.projects.fields.status}
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value)}
            >
              {PROJECT_STATUSES.filter((s) => s !== "archived").map((s) => (
                <option key={s} value={s}>
                  {dict.projects.statuses[s]}
                </option>
              ))}
            </Select>
          </div>
          <Textarea
            label={dict.projects.fields.logline}
            rows={3}
            value={editLogline}
            onChange={(e) => setEditLogline(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setEditingProject(null)}
            >
              {dict.common.cancel}
            </Button>
            <Button type="submit" variant="primary" disabled={editSaving}>
              {editSaving ? dict.common.saving : dict.common.save}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Archive Confirm */}
      <ConfirmDialog
        open={Boolean(confirmArchive)}
        title={dict.projects.detail.confirmArchiveTitle}
        message={dict.projects.detail.confirmArchiveMessage}
        confirmLabel={dict.common.archive}
        cancelLabel={dict.common.cancel}
        busy={actionBusy}
        onConfirm={handleArchiveConfirmed}
        onCancel={() => setConfirmArchive(null)}
      />

      {/* Soft Delete Confirm */}
      <ConfirmDialog
        open={Boolean(confirmTrash)}
        title={dict.projects.detail.confirmTrashTitle}
        message={dict.projects.detail.confirmTrashMessage}
        confirmLabel={dict.common.delete}
        cancelLabel={dict.common.cancel}
        danger
        busy={actionBusy}
        onConfirm={handleTrashConfirmed}
        onCancel={() => setConfirmTrash(null)}
      />
    </AppShell>
  );
}
