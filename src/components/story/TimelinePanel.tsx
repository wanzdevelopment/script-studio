"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { useI18n } from "@/components/providers/I18nProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/FormFields";

interface TimelineEventItem {
  id: string;
  title: string;
  description: string;
  storyDateLabel: string;
  chronologyOrder: number;
  narrativeOrder: number;
  location: string;
  storylineTrack: string;
  sceneId: string | null;
  characterIds: string[];
  notes: string;
  scene: { id: string; sceneNumber: string; heading: string } | null;
}

export function TimelinePanel({ projectId }: { projectId: string }) {
  const { dict } = useI18n();
  const [events, setEvents] = useState<TimelineEventItem[]>([]);
  const [scenes, setScenes] = useState<
    Array<{ id: string; sceneNumber: string; heading: string }>
  >([]);
  const [characters, setCharacters] = useState<
    Array<{ id: string; name: string }>
  >([]);
  const [viewMode, setViewMode] = useState<"chronology" | "narrative" | "dual">(
    "dual"
  );
  const [charFilter, setCharFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  // Create form
  const [title, setTitle] = useState("");
  const [storyDateLabel, setStoryDateLabel] = useState("");
  const [chronologyOrder, setChronologyOrder] = useState(1);
  const [narrativeOrder, setNarrativeOrder] = useState(1);
  const [location, setLocation] = useState("");
  const [storylineTrack, setStorylineTrack] = useState("main");
  const [sceneId, setSceneId] = useState("");
  const [description, setDescription] = useState("");
  const [selectedChars, setSelectedChars] = useState<string[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, stRes] = await Promise.all([
        fetch(`/api/projects/${projectId}/timeline`),
        fetch(`/api/projects/${projectId}/structures`),
      ]);
      if (tRes.ok) {
        const tData = await tRes.json();
        const list: TimelineEventItem[] = tData.events || [];
        setEvents(list);
        setChronologyOrder(list.length + 1);
        setNarrativeOrder(list.length + 1);
      }
      if (stRes.ok) {
        const stData = await stRes.json();
        setScenes(stData.scenes || []);
        setCharacters(stData.characters || []);
      }
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleAddEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const res = await fetch(`/api/projects/${projectId}/timeline`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: title.trim(),
        storyDateLabel: storyDateLabel.trim(),
        chronologyOrder: Number(chronologyOrder),
        narrativeOrder: Number(narrativeOrder),
        location: location.trim(),
        storylineTrack: storylineTrack.trim() || "main",
        sceneId: sceneId || null,
        description: description.trim(),
        characterIds: selectedChars,
      }),
    });
    if (res.ok) {
      setTitle("");
      setStoryDateLabel("");
      setLocation("");
      setDescription("");
      setSceneId("");
      setSelectedChars([]);
      await loadAll();
    }
  }

  async function handleSaveEvent(ev: TimelineEventItem) {
    await fetch(`/api/projects/${projectId}/timeline/${ev.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: ev.title,
        storyDateLabel: ev.storyDateLabel,
        chronologyOrder: Number(ev.chronologyOrder),
        narrativeOrder: Number(ev.narrativeOrder),
        location: ev.location,
        storylineTrack: ev.storylineTrack,
        sceneId: ev.sceneId,
        description: ev.description,
        notes: ev.notes,
        characterIds: ev.characterIds,
      }),
    });
    await loadAll();
  }

  async function handleDeleteEvent(id: string) {
    const res = await fetch(`/api/projects/${projectId}/timeline/${id}`, {
      method: "DELETE",
    });
    if (res.ok) await loadAll();
  }

  const filtered = useMemo(() => {
    return events.filter((ev) =>
      charFilter === "all" ? true : ev.characterIds.includes(charFilter)
    );
  }, [events, charFilter]);

  const byChronology = useMemo(
    () => [...filtered].sort((a, b) => a.chronologyOrder - b.chronologyOrder),
    [filtered]
  );

  const byNarrative = useMemo(
    () => [...filtered].sort((a, b) => a.narrativeOrder - b.narrativeOrder),
    [filtered]
  );

  if (loading) {
    return (
      <div className="text-sm text-[var(--text-muted)]">{dict.common.loading}</div>
    );
  }

  function renderEventCard(ev: TimelineEventItem, badgeNum: number) {
    const isDivergent = ev.chronologyOrder !== ev.narrativeOrder;
    return (
      <div
        key={ev.id}
        className="space-y-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-1 items-center gap-2 min-w-44">
            <Badge tone={isDivergent ? "warning" : "accent"}>#{badgeNum}</Badge>
            <input
              type="text"
              value={ev.title}
              onChange={(e) =>
                setEvents((prev) =>
                  prev.map((x) =>
                    x.id === ev.id ? { ...x, title: e.target.value } : x
                  )
                )
              }
              className="h-7.5 flex-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-sm font-semibold"
            />
          </div>
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => handleSaveEvent(ev)}
            >
              <Save className="h-3.5 w-3.5" />
            </Button>
            <button
              type="button"
              onClick={() => handleDeleteEvent(ev.id)}
              className="rounded p-1 text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-4">
          <Input
            label={dict.story.timeline.storyDateLabel}
            value={ev.storyDateLabel}
            onChange={(e) =>
              setEvents((prev) =>
                prev.map((x) =>
                  x.id === ev.id ? { ...x, storyDateLabel: e.target.value } : x
                )
              )
            }
          />
          <Input
            label={dict.story.timeline.chronologyOrder}
            type="number"
            value={ev.chronologyOrder}
            onChange={(e) =>
              setEvents((prev) =>
                prev.map((x) =>
                  x.id === ev.id
                    ? { ...x, chronologyOrder: Number(e.target.value) }
                    : x
                )
              )
            }
          />
          <Input
            label={dict.story.timeline.narrativeOrder}
            type="number"
            value={ev.narrativeOrder}
            onChange={(e) =>
              setEvents((prev) =>
                prev.map((x) =>
                  x.id === ev.id
                    ? { ...x, narrativeOrder: Number(e.target.value) }
                    : x
                )
              )
            }
          />
          <Input
            label={dict.story.timeline.location}
            value={ev.location}
            onChange={(e) =>
              setEvents((prev) =>
                prev.map((x) =>
                  x.id === ev.id ? { ...x, location: e.target.value } : x
                )
              )
            }
          />
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <Select
            label={dict.story.timeline.relatedScene}
            value={ev.sceneId || ""}
            onChange={(e) =>
              setEvents((prev) =>
                prev.map((x) =>
                  x.id === ev.id ? { ...x, sceneId: e.target.value || null } : x
                )
              )
            }
          >
            <option value="">{dict.common.none}</option>
            {scenes.map((sc) => (
              <option key={sc.id} value={sc.id}>
                #{sc.sceneNumber} · {sc.heading}
              </option>
            ))}
          </Select>
          <Input
            label={dict.story.timeline.storylineTrack}
            value={ev.storylineTrack}
            onChange={(e) =>
              setEvents((prev) =>
                prev.map((x) =>
                  x.id === ev.id ? { ...x, storylineTrack: e.target.value } : x
                )
              )
            }
          />
        </div>

        <Textarea
          label={dict.story.timeline.notes}
          rows={2}
          value={ev.description}
          onChange={(e) =>
            setEvents((prev) =>
              prev.map((x) =>
                x.id === ev.id ? { ...x, description: e.target.value } : x
              )
            )
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Add Event Form */}
      <form
        onSubmit={handleAddEvent}
        className="space-y-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
      >
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <Input
              label={dict.story.timeline.eventTitle}
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <Input
            label={dict.story.timeline.storyDateLabel}
            value={storyDateLabel}
            onChange={(e) => setStoryDateLabel(e.target.value)}
          />
          <Input
            label={dict.story.timeline.location}
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <Input
            label={dict.story.timeline.chronologyOrder}
            type="number"
            value={chronologyOrder}
            onChange={(e) => setChronologyOrder(Number(e.target.value))}
          />
          <Input
            label={dict.story.timeline.narrativeOrder}
            type="number"
            value={narrativeOrder}
            onChange={(e) => setNarrativeOrder(Number(e.target.value))}
          />
          <Input
            label={dict.story.timeline.storylineTrack}
            value={storylineTrack}
            onChange={(e) => setStorylineTrack(e.target.value)}
          />
          <Select
            label={dict.story.timeline.relatedScene}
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
        </div>

        <Textarea
          label={dict.story.timeline.notes}
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        {characters.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[var(--text-secondary)]">
              {dict.story.beats.involvedCharacters}:
            </span>
            {characters.map((c) => {
              const active = selectedChars.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() =>
                    setSelectedChars((prev) =>
                      active ? prev.filter((x) => x !== c.id) : [...prev, c.id]
                    )
                  }
                  className={`rounded border px-2 py-0.5 text-[11px] cursor-pointer ${
                    active
                      ? "border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]"
                      : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                  }`}
                >
                  {c.name}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex justify-end">
          <Button type="submit" variant="primary" size="sm">
            <Plus className="h-3.5 w-3.5" />
            {dict.story.timeline.addEvent}
          </Button>
        </div>
      </form>

      {/* View Mode & Character Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["dual", dict.story.timeline.dualCompareView],
              ["chronology", dict.story.timeline.chronologyView],
              ["narrative", dict.story.timeline.narrativeView],
            ] as const
          ).map(([mode, label]) => (
            <Button
              key={mode}
              size="sm"
              variant={viewMode === mode ? "primary" : "secondary"}
              onClick={() => setViewMode(mode)}
            >
              {label}
            </Button>
          ))}
        </div>

        {characters.length > 0 && (
          <div className="w-56">
            <Select
              value={charFilter}
              onChange={(e) => setCharFilter(e.target.value)}
            >
              <option value="all">
                {dict.story.timeline.filterCharacter}: {dict.common.all}
              </option>
              {characters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-muted)]">
          {dict.story.timeline.emptyDesc}
        </div>
      ) : viewMode === "dual" ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              {dict.story.timeline.chronologyView}
            </h3>
            {byChronology.map((ev) => renderEventCard(ev, ev.chronologyOrder))}
          </div>
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              {dict.story.timeline.narrativeView}
            </h3>
            {byNarrative.map((ev) => renderEventCard(ev, ev.narrativeOrder))}
          </div>
        </div>
      ) : viewMode === "chronology" ? (
        <div className="space-y-3">
          {byChronology.map((ev) => renderEventCard(ev, ev.chronologyOrder))}
        </div>
      ) : (
        <div className="space-y-3">
          {byNarrative.map((ev) => renderEventCard(ev, ev.narrativeOrder))}
        </div>
      )}
    </div>
  );
}
