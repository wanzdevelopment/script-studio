"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, ExternalLink, Paperclip, Plus, Search, Trash2, Upload } from "lucide-react";
import { useI18n } from "@/components/providers/I18nProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/FormFields";
import { formatDateTime } from "@/lib/format";

interface NoteItem {
  id: string;
  title: string;
  content: string;
  chapterOrAct: string;
  sourceUrl: string;
  sourceCitation: string;
  category: string;
  character: { id: string; name: string } | null;
  scene: { id: string; sceneNumber: string; heading: string } | null;
  storyElement: { id: string; title: string } | null;
  attachments: Array<{ id: string; fileName: string; mimeType: string }>;
  tags: string[];
  updatedAt: string;
}

export function NotesResearchPanel({ projectId }: { projectId: string }) {
  const { dict, locale } = useI18n();
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [characters, setCharacters] = useState<
    Array<{ id: string; name: string }>
  >([]);
  const [scenes, setScenes] = useState<
    Array<{ id: string; sceneNumber: string; heading: string }>
  >([]);
  const [storyElements, setStoryElements] = useState<
    Array<{ id: string; title: string }>
  >([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [query, setQuery] = useState("");
  const [charFilter, setCharFilter] = useState("all");
  const [sceneFilter, setSceneFilter] = useState("all");

  // Create Note form
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [chapterOrAct, setChapterOrAct] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceCitation, setSourceCitation] = useState("");
  const [characterId, setCharacterId] = useState("");
  const [sceneId, setSceneId] = useState("");
  const [storyElementId, setStoryElementId] = useState("");
  const [tagsText, setTagsText] = useState("");

  const loadRefs = useCallback(async () => {
    const [stRes, sbRes] = await Promise.all([
      fetch(`/api/projects/${projectId}/structures`),
      fetch(`/api/projects/${projectId}/story-bible`),
    ]);
    if (stRes.ok) {
      const stData = await stRes.json();
      setCharacters(stData.characters || []);
      setScenes(stData.scenes || []);
    }
    if (sbRes.ok) {
      const sbData = await sbRes.json();
      setStoryElements(sbData.elements || []);
    }
  }, [projectId]);

  const loadNotes = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (charFilter !== "all") params.set("characterId", charFilter);
      if (sceneFilter !== "all") params.set("sceneId", sceneFilter);

      const res = await fetch(
        `/api/projects/${projectId}/notes?${params.toString()}`
      );
      if (res.ok) {
        const data = await res.json();
        setNotes(data.notes || []);
      }
    } finally {
      setLoading(false);
    }
  }, [projectId, query, charFilter, sceneFilter]);

  useEffect(() => {
    loadRefs();
  }, [loadRefs]);

  useEffect(() => {
    const t = setTimeout(loadNotes, 180);
    return () => clearTimeout(t);
  }, [loadNotes]);

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const tags = tagsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const res = await fetch(`/api/projects/${projectId}/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: title.trim(),
        content,
        chapterOrAct: chapterOrAct.trim(),
        sourceUrl: sourceUrl.trim(),
        sourceCitation: sourceCitation.trim(),
        characterId: characterId || null,
        sceneId: sceneId || null,
        storyElementId: storyElementId || null,
        tags,
      }),
    });
    if (res.ok) {
      setTitle("");
      setContent("");
      setChapterOrAct("");
      setSourceUrl("");
      setSourceCitation("");
      setCharacterId("");
      setSceneId("");
      setStoryElementId("");
      setTagsText("");
      await loadNotes();
    }
  }

  async function handleNoteUpload(
    noteId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("projectId", projectId);
    fd.append("noteId", noteId);
    const res = await fetch("/api/attachments", { method: "POST", body: fd });
    if (res.ok) await loadNotes();
  }

  async function handleDeleteNote(noteId: string) {
    const res = await fetch(`/api/projects/${projectId}/notes/${noteId}`, {
      method: "DELETE",
    });
    if (res.ok) await loadNotes();
  }

  return (
    <div className="space-y-5">
      {/* Add Note Form */}
      <form
        onSubmit={handleAddNote}
        className="space-y-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <Input
            label={dict.story.notes.noteTitle}
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Input
            label={dict.story.notes.chapterOrAct}
            value={chapterOrAct}
            onChange={(e) => setChapterOrAct(e.target.value)}
          />
          <Input
            label={dict.story.notes.tagsPlaceholder}
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
          />
        </div>

        <Textarea
          label={dict.story.notes.content}
          rows={3}
          value={content}
          onChange={(e) => setContent(e.target.value)}
        />

        <div className="grid gap-3 sm:grid-cols-3">
          <Select
            label={dict.story.notes.linkedCharacter}
            value={characterId}
            onChange={(e) => setCharacterId(e.target.value)}
          >
            <option value="">{dict.common.none}</option>
            {characters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Select
            label={dict.story.notes.linkedScene}
            value={sceneId}
            onChange={(e) => setSceneId(e.target.value)}
          >
            <option value="">{dict.common.none}</option>
            {scenes.map((sc) => (
              <option key={sc.id} value={sc.id}>
                #{sc.sceneNumber} · {sc.heading}
              </option>
            ))}
          </Select>
          <Select
            label={dict.story.notes.linkedStoryElement}
            value={storyElementId}
            onChange={(e) => setStoryElementId(e.target.value)}
          >
            <option value="">{dict.common.none}</option>
            {storyElements.map((se) => (
              <option key={se.id} value={se.id}>
                {se.title}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label={dict.story.notes.sourceCitation}
            value={sourceCitation}
            onChange={(e) => setSourceCitation(e.target.value)}
          />
          <Input
            label={dict.story.notes.sourceUrl}
            type="url"
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
          />
        </div>

        <div className="flex justify-end">
          <Button type="submit" variant="primary" size="sm">
            <Plus className="h-3.5 w-3.5" />
            {dict.story.notes.addNote}
          </Button>
        </div>
      </form>

      {/* Search & Filter */}
      <div className="grid gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 md:grid-cols-12">
        <div className="relative md:col-span-6">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={dict.story.notes.searchPlaceholder}
            className="h-9 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-9 pr-3 text-sm focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>
        <div className="md:col-span-3">
          <Select
            value={charFilter}
            onChange={(e) => setCharFilter(e.target.value)}
          >
            <option value="all">
              {dict.story.notes.linkedCharacter}: {dict.common.all}
            </option>
            {characters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="md:col-span-3">
          <Select
            value={sceneFilter}
            onChange={(e) => setSceneFilter(e.target.value)}
          >
            <option value="all">
              {dict.story.notes.linkedScene}: {dict.common.all}
            </option>
            {scenes.map((sc) => (
              <option key={sc.id} value={sc.id}>
                #{sc.sceneNumber} · {sc.heading}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {loading ? (
        <div className="text-sm text-[var(--text-muted)]">
          {dict.common.loading}
        </div>
      ) : notes.length === 0 ? (
        <div className="rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-muted)]">
          {dict.story.notes.emptyDesc}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {notes.map((n) => (
            <div
              key={n.id}
              className="flex flex-col justify-between rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                    {n.title}
                  </h4>
                  <button
                    type="button"
                    onClick={() => handleDeleteNote(n.id)}
                    className="rounded p-1 text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {n.chapterOrAct && <Badge>{n.chapterOrAct}</Badge>}
                  {n.character && <Badge tone="accent">{n.character.name}</Badge>}
                  {n.scene && (
                    <Badge tone="saved">#{n.scene.sceneNumber}</Badge>
                  )}
                  {n.storyElement && <Badge>{n.storyElement.title}</Badge>}
                </div>

                {n.content && (
                  <p className="mt-2.5 whitespace-pre-wrap leading-relaxed text-[var(--text-secondary)]">
                    {n.content}
                  </p>
                )}

                {(n.sourceCitation || n.sourceUrl) && (
                  <div className="mt-2.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)]">
                    {n.sourceCitation && <div>{n.sourceCitation}</div>}
                    {n.sourceUrl && (
                      <a
                        href={n.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[var(--accent-primary)] hover:underline"
                      >
                        {n.sourceUrl}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                )}

                {n.tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {n.tags.map((t) => (
                      <span
                        key={t}
                        className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[10px]"
                      >
                        #{t}
                      </span>
                    ))}
                  </div>
                )}

                {n.attachments.length > 0 && (
                  <div className="mt-2.5 space-y-1">
                    {n.attachments.map((att) => (
                      <a
                        key={att.id}
                        href={`/api/attachments/${att.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1.5 text-[11px] text-[var(--accent-primary)] hover:underline"
                      >
                        <Paperclip className="h-3 w-3" />
                        <span className="truncate">{att.fileName}</span>
                        <Download className="h-3 w-3" />
                      </a>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2 text-[11px] text-[var(--text-muted)]">
                <span>{formatDateTime(n.updatedAt, locale)}</span>
                <label className="inline-flex cursor-pointer items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                  <Upload className="h-3 w-3" />
                  {dict.common.upload}
                  <input
                    type="file"
                    className="hidden"
                    onChange={(e) => handleNoteUpload(n.id, e)}
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
