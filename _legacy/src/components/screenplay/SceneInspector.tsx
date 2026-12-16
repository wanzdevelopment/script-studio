"use client";

import React, { useEffect, useState } from "react";
import { Users } from "lucide-react";
import { useI18n } from "@/components/providers/I18nProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/FormFields";
import { FONT_FAMILY_LABELS } from "@/lib/screenplay/formatting";
import type {
  ClientScene,
  ScreenplaySettingsResolved,
} from "@/lib/screenplay/types";

export function SceneInspector({
  scene,
  settings,
  projectCharacters,
  onSaveSceneMeta,
}: {
  scene: ClientScene | null;
  settings: ScreenplaySettingsResolved;
  projectCharacters: Array<{ id: string; name: string }>;
  onSaveSceneMeta: (
    sceneId: string,
    payload: {
      sceneNumber: string;
      intExt: string;
      location: string;
      timeOfDay: string;
      actLabel: string;
      synopsis: string;
      notes: string;
      characterIds?: string[];
    }
  ) => Promise<void>;
}) {
  const { dict } = useI18n();
  const [sceneNumber, setSceneNumber] = useState("");
  const [intExt, setIntExt] = useState("");
  const [location, setLocation] = useState("");
  const [timeOfDay, setTimeOfDay] = useState("");
  const [actLabel, setActLabel] = useState("");
  const [synopsis, setSynopsis] = useState("");
  const [notes, setNotes] = useState("");
  const [characterIds, setCharacterIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!scene) return;
    setSceneNumber(scene.sceneNumber);
    setIntExt(scene.intExt);
    setLocation(scene.location);
    setTimeOfDay(scene.timeOfDay);
    setActLabel(scene.actLabel);
    setSynopsis(scene.synopsis);
    setNotes(scene.notes);
    setCharacterIds(scene.characterIds || []);
  }, [scene]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!scene) return;
    setSaving(true);
    try {
      await onSaveSceneMeta(scene.id, {
        sceneNumber: sceneNumber.trim(),
        intExt: intExt.trim(),
        location: location.trim(),
        timeOfDay: timeOfDay.trim(),
        actLabel: actLabel.trim(),
        synopsis: synopsis.trim(),
        notes: notes.trim(),
        characterIds,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto p-3.5 space-y-4">
      <div className="border-b border-[var(--border-subtle)] pb-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          {dict.editor.inspector.title}
        </span>
      </div>

      {!scene ? (
        <p className="text-xs leading-relaxed text-[var(--text-muted)]">
          {dict.editor.inspector.noActiveScene}
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Input
              label={dict.editor.inspector.sceneNumber}
              value={sceneNumber}
              onChange={(e) => setSceneNumber(e.target.value)}
            />
            <Input
              label={dict.editor.inspector.intExt}
              value={intExt}
              onChange={(e) => setIntExt(e.target.value)}
            />
          </div>

          <Input
            label={dict.editor.inspector.location}
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />

          <div className="grid grid-cols-2 gap-2">
            <Input
              label={dict.editor.inspector.timeOfDay}
              value={timeOfDay}
              onChange={(e) => setTimeOfDay(e.target.value)}
            />
            <Input
              label={dict.editor.inspector.actLabel}
              value={actLabel}
              onChange={(e) => setActLabel(e.target.value)}
            />
          </div>

          <Textarea
            label={dict.editor.inspector.synopsis}
            rows={3}
            value={synopsis}
            onChange={(e) => setSynopsis(e.target.value)}
          />

          <Textarea
            label={dict.editor.inspector.notes}
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          {/* Link Project Characters */}
          {projectCharacters.length > 0 && (
            <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5">
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                {dict.editor.inspector.charactersInScene}
              </div>
              <div className="flex flex-wrap gap-1">
                {projectCharacters.map((ch) => {
                  const active = characterIds.includes(ch.id);
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() =>
                        setCharacterIds((prev) =>
                          active
                            ? prev.filter((x) => x !== ch.id)
                            : [...prev, ch.id]
                        )
                      }
                      className={`rounded border px-2 py-0.5 text-[11px] cursor-pointer ${
                        active
                          ? "border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)] font-medium"
                          : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                      }`}
                    >
                      {ch.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <Button
            type="submit"
            variant="secondary"
            size="sm"
            className="w-full"
            disabled={saving}
          >
            {saving ? dict.common.saving : dict.editor.inspector.saveSceneMeta}
          </Button>

          <div className="border-t border-[var(--border-subtle)] pt-3">
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
              <Users className="h-3.5 w-3.5" />
              <span>{dict.editor.inspector.charactersInScene}</span>
            </div>
            {scene.characters.length === 0 ? (
              <p className="text-[11px] text-[var(--text-muted)]">
                {dict.editor.inspector.noCharactersInScene}
              </p>
            ) : (
              <div className="flex flex-wrap gap-1">
                {scene.characters.map((c) => (
                  <Badge key={c} tone="accent">
                    {c}
                  </Badge>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 text-[11px]">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="font-semibold text-[var(--text-primary)]">
                  {scene.beatCount}
                </div>
                <div className="text-[var(--text-muted)]">
                  {dict.editor.inspector.linkedBeats}
                </div>
              </div>
              <div>
                <div className="font-semibold text-[var(--text-primary)]">
                  {scene.timelineCount}
                </div>
                <div className="text-[var(--text-muted)]">
                  {dict.editor.inspector.linkedTimeline}
                </div>
              </div>
            </div>
            {scene.linkedBeats && scene.linkedBeats.length > 0 && (
              <div className="border-t border-[var(--border-subtle)] pt-1.5 space-y-0.5">
                {scene.linkedBeats.map((b) => (
                  <div key={b.id} className="truncate text-[var(--text-secondary)]">
                    • {b.title}
                  </div>
                ))}
              </div>
            )}
            {scene.linkedEvents && scene.linkedEvents.length > 0 && (
              <div className="border-t border-[var(--border-subtle)] pt-1.5 space-y-0.5">
                {scene.linkedEvents.map((ev) => (
                  <div key={ev.id} className="truncate text-[var(--text-secondary)]">
                    • {ev.title}
                    {ev.storyDateLabel ? ` (${ev.storyDateLabel})` : ""}
                  </div>
                ))}
              </div>
            )}
          </div>
        </form>
      )}

      <div className="border-t border-[var(--border-subtle)] pt-3 text-[11px] text-[var(--text-muted)]">
        <div className="font-medium text-[var(--text-secondary)]">
          {dict.editor.inspector.formatSummary}
        </div>
        <div className="mt-1">
          {settings.formatStandard === "vietnamese_custom"
            ? dict.projects.formats.vietnamese_custom
            : dict.projects.formats.international}
        </div>
        <div className="mt-0.5 uppercase">
          {settings.paperSize.replace("_", " ")} ·{" "}
          {FONT_FAMILY_LABELS[settings.fontFamily] ??
            settings.fontFamily.replaceAll("_", " ")}{" "}
          {settings.fontSizePt}pt
        </div>
      </div>
    </div>
  );
}
