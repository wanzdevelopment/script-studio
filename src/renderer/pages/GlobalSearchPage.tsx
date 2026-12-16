import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import type { ProjectListItemDto } from "@shared/contracts/project.contract";
import {
  GLOBAL_SEARCH_ENTITY_TYPES,
  type GlobalSearchEntityType,
  type GlobalSearchResultDto,
} from "@shared/contracts/search.contract";
import { formatDateShort } from "@shared/utils/format";
import { desktopApi } from "@renderer/api/client";
import { AppShell } from "@renderer/components/layout/AppShell";
import { Badge } from "@renderer/components/ui/Badge";
import { Button } from "@renderer/components/ui/Button";
import { SelectInput, TextInput } from "@renderer/components/ui/FormFields";
import { useI18n } from "@renderer/providers/I18nProvider";

export function GlobalSearchPage() {
  const { dict, locale } = useI18n();

  const [projects, setProjects] = useState<ProjectListItemDto[]>([]);
  const [q, setQ] = useState("");
  const [projectId, setProjectId] = useState("all");
  const [selectedTypes, setSelectedTypes] = useState<GlobalSearchEntityType[]>(
    []
  );
  const [character, setCharacter] = useState("");
  const [location, setLocation] = useState("");
  const [tag, setTag] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [results, setResults] = useState<GlobalSearchResultDto[]>([]);
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void desktopApi.projects
      .list({ archived: false })
      .then(setProjects)
      .catch(() => {});
  }, []);

  function toggleType(t: GlobalSearchEntityType) {
    setSelectedTypes((prev) =>
      prev.includes(t) ? prev.filter((item) => item !== t) : [...prev, t]
    );
  }

  async function handleSearch(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await desktopApi.search.global({
        q: q.trim(),
        types: selectedTypes,
        projectId,
        character: character.trim(),
        location: location.trim(),
        tag: tag.trim(),
        dateFrom: dateFrom.trim(),
        dateTo: dateTo.trim(),
      });
      setResults(res.results);
      setSearched(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell pageTitle={dict.search.title} pageSubtitle={dict.search.subtitle}>
      <div className="space-y-5">
        <form
          onSubmit={(e) => void handleSearch(e)}
          className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
        >
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-[240px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <TextInput
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={dict.search.placeholder}
                className="pl-9"
              />
            </div>
            <Button type="submit" disabled={busy}>
              <Search className="h-3.5 w-3.5" />
              {dict.search.searchAction}
            </Button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {GLOBAL_SEARCH_ENTITY_TYPES.map((t) => {
              const active = selectedTypes.includes(t);
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => toggleType(t)}
                  className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {dict.search.types[t]}
                </button>
              );
            })}
          </div>

          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <SelectInput
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
            >
              <option value="all">{dict.search.allProjects}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </SelectInput>
            <TextInput
              value={character}
              onChange={(e) => setCharacter(e.target.value)}
              placeholder={dict.search.characterFilter}
            />
            <TextInput
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder={dict.search.locationFilter}
            />
            <TextInput
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              placeholder={dict.search.tagFilter}
            />
            <TextInput
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              title={dict.search.dateFrom}
            />
            <TextInput
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              title={dict.search.dateTo}
            />
          </div>
        </form>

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

        {!searched ? (
          <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-muted)]">
            {dict.search.emptyPrompt}
          </div>
        ) : results.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-muted)]">
            {dict.search.emptyNoMatches}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="text-xs font-medium text-[var(--text-muted)]">
              {results.length} {dict.search.resultsCount}
            </div>
            <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              {results.map((r) => (
                <Link
                  key={`${r.entityType}-${r.id}`}
                  to={r.href}
                  className="block px-4 py-3.5 hover:bg-[var(--bg-canvas)]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge tone="accent">
                        {dict.search.types[r.entityType] ?? r.entityType}
                      </Badge>
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        {r.title}
                      </span>
                    </div>
                    <span className="text-xs text-[var(--text-muted)]">
                      {formatDateShort(r.updatedAt, locale)}
                    </span>
                  </div>
                  {r.snippet && (
                    <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">
                      {r.snippet}
                    </p>
                  )}
                  {r.projectTitle && (
                    <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                      {r.projectTitle}
                    </div>
                  )}
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
