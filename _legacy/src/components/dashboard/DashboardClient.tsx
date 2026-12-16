"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  FileText,
  Film,
  FolderPlus,
  Plus,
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
import { formatDateTime } from "@/lib/format";
import type { Dictionary } from "@/i18n";

interface DashboardProject {
  id: string;
  title: string;
  projectType: string;
  genre: string;
  logline: string;
  status: string;
  updatedAt: string;
  createdAt: string;
  lastOpenedAt: string | null;
  primaryScreenplayId: string | null;
  stats: {
    screenplayCount: number;
    totalWords: number;
    totalPages: number;
    totalScenes: number;
    documentCount: number;
  };
}

interface DashboardDocument {
  id: string;
  title: string;
  docType: string;
  updatedAt: string;
  currentRevision: number;
  project: { id: string; title: string } | null;
}

interface DashboardPayload {
  summary: {
    totalActiveProjects: number;
    totalDocuments: number;
  };
  recentProjects: DashboardProject[];
  activeProjects: DashboardProject[];
  newestProjects: DashboardProject[];
  recentDocuments: DashboardDocument[];
}

export function DashboardClient({
  user,
  workspace,
}: {
  user: AppShellUser;
  workspace: AppShellWorkspace;
}) {
  const { dict, locale } = useI18n();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/dashboard")
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (active && payload) setData(payload);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const latestProject = data?.recentProjects?.[0];

  function statusTone(status: string): "neutral" | "accent" | "saved" | "warning" {
    if (status === "completed") return "saved";
    if (status === "drafting" || status === "revising") return "accent";
    if (status === "in_development") return "warning";
    return "neutral";
  }

  function renderProjectRow(p: DashboardProject) {
    const typeLabel =
      dict.projects.types[p.projectType as keyof Dictionary["projects"]["types"]] ||
      p.projectType;
    const statusLabel =
      dict.projects.statuses[
        p.status as keyof Dictionary["projects"]["statuses"]
      ] || p.status;

    return (
      <Link
        key={p.id}
        href={`/projects/${p.id}`}
        className="flex flex-col justify-between gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 hover:border-[var(--border-strong)] transition-colors"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
              {p.title}
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {typeLabel}
              {p.genre ? ` · ${p.genre}` : ""}
            </p>
          </div>
          <Badge tone={statusTone(p.status)}>{statusLabel}</Badge>
        </div>

        {p.logline && (
          <p className="line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
            {p.logline}
          </p>
        )}

        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-[11px] text-[var(--text-muted)]">
          <span>
            {p.stats.totalPages} {dict.dashboard.pagesCount} ·{" "}
            {p.stats.totalWords} {dict.dashboard.wordsCount} ·{" "}
            {p.stats.documentCount} {dict.dashboard.documentsCount}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {formatDateTime(p.updatedAt, locale)}
          </span>
        </div>
      </Link>
    );
  }

  const contextPanel = (
    <div className="space-y-4">
      <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
        <div className="text-xs font-medium text-[var(--text-secondary)]">
          {dict.dashboard.workspaceOverview}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div>
            <div className="text-lg font-semibold text-[var(--text-primary)]">
              {data ? data.summary.totalActiveProjects : "—"}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              {dict.dashboard.totalActiveProjects}
            </div>
          </div>
          <div>
            <div className="text-lg font-semibold text-[var(--text-primary)]">
              {data ? data.summary.totalDocuments : "—"}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              {dict.dashboard.totalDocuments}
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <Link href="/projects/new" className="block">
          <Button variant="primary" className="w-full justify-start">
            <FolderPlus className="h-4 w-4" />
            {dict.dashboard.newProjectShortcut}
          </Button>
        </Link>
        <Link href="/documents" className="block">
          <Button variant="secondary" className="w-full justify-start">
            <FileText className="h-4 w-4" />
            {dict.dashboard.newDocumentShortcut}
          </Button>
        </Link>
        {latestProject && (
          <Link
            href={
              latestProject.primaryScreenplayId
                ? `/projects/${latestProject.id}/screenplay/${latestProject.primaryScreenplayId}`
                : `/projects/${latestProject.id}`
            }
            className="block"
          >
            <Button variant="ghost" className="w-full justify-between">
              <span className="truncate">
                {dict.dashboard.continueWritingShortcut}
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            </Button>
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <AppShell
      user={user}
      workspace={workspace}
      pageTitle={dict.dashboard.title}
      pageSubtitle={dict.dashboard.subtitle}
      contextPanelTitle={dict.dashboard.workspaceOverview}
      contextPanel={contextPanel}
      headerActions={
        <Link href="/projects/new">
          <Button variant="primary" size="sm">
            <Plus className="h-3.5 w-3.5" />
            {dict.dashboard.newProjectShortcut}
          </Button>
        </Link>
      }
    >
      {/* Quick Actions Strip */}
      <div className="mb-6 flex flex-wrap items-center gap-2.5">
        <Link href="/projects/new">
          <Button variant="primary">
            <FolderPlus className="h-4 w-4" />
            {dict.dashboard.newProjectShortcut}
          </Button>
        </Link>
        {latestProject && (
          <Link
            href={
              latestProject.primaryScreenplayId
                ? `/projects/${latestProject.id}/screenplay/${latestProject.primaryScreenplayId}`
                : `/projects/${latestProject.id}`
            }
          >
            <Button variant="secondary">
              <Film className="h-4 w-4" />
              {dict.dashboard.continueWritingShortcut}: {latestProject.title}
            </Button>
          </Link>
        )}
        <Link href="/documents">
          <Button variant="secondary">
            <FileText className="h-4 w-4" />
            {dict.documents.title}
          </Button>
        </Link>
      </div>

      {loading ? (
        <div className="text-sm text-[var(--text-muted)]">
          {dict.common.loading}
        </div>
      ) : !data ||
        (data.recentProjects.length === 0 &&
          data.recentDocuments.length === 0) ? (
        <EmptyState
          icon={<Film className="h-8 w-8" />}
          title={dict.dashboard.noProjectsYet}
          description={dict.dashboard.noProjectsHint}
          action={
            <Link href="/projects/new">
              <Button variant="primary">
                <Plus className="h-4 w-4" />
                {dict.dashboard.newProjectShortcut}
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-8">
          {/* Active Projects */}
          {data.activeProjects.length > 0 && (
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  {dict.dashboard.activeProjects}
                </h2>
                <Link
                  href="/projects"
                  className="text-xs text-[var(--accent-primary)] hover:underline"
                >
                  {dict.common.all}
                </Link>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {data.activeProjects.map(renderProjectRow)}
              </div>
            </section>
          )}

          {/* Recent Projects */}
          {data.recentProjects.length > 0 && (
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  {dict.dashboard.recentProjects}
                </h2>
                <Link
                  href="/projects"
                  className="text-xs text-[var(--accent-primary)] hover:underline"
                >
                  {dict.common.all}
                </Link>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {data.recentProjects.map(renderProjectRow)}
              </div>
            </section>
          )}

          {/* Newly Created Projects */}
          {data.newestProjects.length > 0 && (
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  {dict.dashboard.newestProjects}
                </h2>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {data.newestProjects.map(renderProjectRow)}
              </div>
            </section>
          )}

          {/* Recent Documents */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {dict.dashboard.recentDocuments}
              </h2>
              <Link
                href="/documents"
                className="text-xs text-[var(--accent-primary)] hover:underline"
              >
                {dict.common.all}
              </Link>
            </div>
            {data.recentDocuments.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                {dict.dashboard.noDocumentsYet}
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                {data.recentDocuments.map((doc) => {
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
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {doc.title}
                        </div>
                        <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                          {typeLabel}
                          {doc.project ? ` · ${doc.project.title}` : ""}
                          {` · v${doc.currentRevision}`}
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
          </section>
        </div>
      )}
    </AppShell>
  );
}
