"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import {
  AppShell,
  type AppShellUser,
  type AppShellWorkspace,
} from "@/components/layout/AppShell";
import { useI18n } from "@/components/providers/I18nProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, Select } from "@/components/ui/FormFields";
import { formatDateTime } from "@/lib/format";
import type { GlobalSearchResult } from "@/app/api/search/route";

const ALL_ENTITY_TYPES: Array<GlobalSearchResult["entityType"]> = [
  "project",
  "screenplay",
  "scene",
  "dialogue",
  "character",
  "story_bible",
  "note",
  "document",
  "episode",
  "timeline",
];

export function GlobalSearchClient({
  user,
  workspace,
  projects,
}: {
  user: AppShellUser;
  workspace: AppShellWorkspace;
  projects: Array<{ id: string; title: string }>;
}) {
  const { dict, locale } = useI18n();
  const [query, setQuery] = useState("");
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [projectId, setProjectId] = useState("all");
  const [tag, setTag] = useState("");
  const [character, setCharacter] = useState("");
  const [location, setLocation] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [results, setResults] = useState<GlobalSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const runSearch = useCallback(async () => {
    const hasCriteria =
      query.trim() ||
      selectedTypes.length > 0 ||
      projectId !== "all" ||
      tag.trim() ||
      character.trim() ||
      location.trim() ||
      dateFrom ||
      dateTo;

    if (!hasCriteria) {
      setResults([]);
      setHasSearched(false);
      return;
    }

    setLoading(true);
    setHasSearched(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (selectedTypes.length > 0) params.set("types", selectedTypes.join(","));
      if (projectId !== "all") params.set("projectId", projectId);
      if (tag.trim()) params.set("tag", tag.trim());
      if (character.trim()) params.set("character", character.trim());
      if (location.trim()) params.set("location", location.trim());
      if (dateFrom) params.set("dateFrom", dateFrom);
      if (dateTo) params.set("dateTo", dateTo);

      const res = await fetch(`/api/search?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setResults(data.results || []);
      }
    } finally {
      setLoading(false);
    }
  }, [query, selectedTypes, projectId, tag, character, location, dateFrom, dateTo]);

  useEffect(() => {
    const t = setTimeout(runSearch, 220);
    return () => clearTimeout(t);
  }, [runSearch]);

  function toggleType(t: string) {
    setSelectedTypes((prev) =>
      prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]
    );
  }

  return (
    <AppShell
      user={user}
      workspace={workspace}
      pageTitle={dict.search.title}
      pageSubtitle={dict.search.subtitle}
    >
      <div className="space-y-4">
        {/* Main Search & Filters */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSearch();
          }}
          className="space-y-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
        >
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-60 flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={dict.search.placeholder}
                className="h-9 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-9 pr-3 text-sm focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
            <Button type="submit" variant="primary">
              {dict.search.searchAction}
            </Button>
          </div>

          {/* Entity Type Filter Chips */}
          <div className="flex flex-wrap gap-1.5">
            {ALL_ENTITY_TYPES.map((t) => {
              const active = selectedTypes.includes(t);
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => toggleType(t)}
                  className={`rounded border px-2.5 py-1 text-xs cursor-pointer transition-colors ${
                    active
                      ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  {dict.search.types[t]}
                </button>
              );
            })}
          </div>

          {/* Advanced Filters */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <Select
              label={dict.documents.linkedProject}
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
            >
              <option value="all">{dict.search.allProjects}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </Select>
            <Input
              label={dict.search.tagFilter}
              value={tag}
              onChange={(e) => setTag(e.target.value)}
            />
            <Input
              label={dict.search.characterFilter}
              value={character}
              onChange={(e) => setCharacter(e.target.value)}
            />
            <Input
              label={dict.search.locationFilter}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
            <Input
              label={dict.search.dateFrom}
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
            <Input
              label={dict.search.dateTo}
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
          </div>
        </form>

        {/* Results */}
        {loading ? (
          <div className="text-sm text-[var(--text-muted)]">
            {dict.common.loading}
          </div>
        ) : !hasSearched ? (
          <EmptyState
            icon={<Search className="h-8 w-8" />}
            title={dict.search.title}
            description={dict.search.emptyPrompt}
          />
        ) : results.length === 0 ? (
          <EmptyState
            icon={<Search className="h-8 w-8" />}
            title={dict.search.emptyNoMatches}
          />
        ) : (
          <div className="space-y-2">
            <div className="text-xs text-[var(--text-muted)]">
              {results.length} {dict.search.resultsCount}
            </div>
            <div className="divide-y divide-[var(--border-subtle)] rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              {results.map((r) => (
                <Link
                  key={`${r.entityType}-${r.id}`}
                  href={r.href}
                  className="flex flex-col gap-1 px-4 py-3 hover:bg-[var(--bg-canvas)] transition-colors sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="accent">
                        {dict.search.types[r.entityType]}
                      </Badge>
                      <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {r.title}
                      </span>
                      {r.projectTitle && (
                        <span className="text-xs text-[var(--text-muted)]">
                          · {r.projectTitle}
                        </span>
                      )}
                    </div>
                    {r.snippet && (
                      <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">
                        {r.snippet}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                    {formatDateTime(r.updatedAt, locale)}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
