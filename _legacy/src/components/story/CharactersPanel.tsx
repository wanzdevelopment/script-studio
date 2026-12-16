"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ImagePlus, Link2, Plus, Save, Trash2, Users } from "lucide-react";
import { useI18n } from "@/components/providers/I18nProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/FormFields";
import {
  RELATIONSHIP_TYPES,
  type CharacterDevelopmentProfile,
  type CharacterPhysicalProfile,
  type CharacterPsychologicalProfile,
} from "@/lib/story/templates";
import { CharacterRelationshipGraph } from "./CharacterRelationshipGraph";

interface CharacterItem {
  id: string;
  name: string;
  nickname: string;
  age: string;
  gender: string;
  occupation: string;
  role: string;
  species: string;
  firstAppearance: string;
  avatarAttachmentId: string | null;
  isUniverseShared: boolean;
  universeTag: string;
  physicalProfile: CharacterPhysicalProfile;
  psychologicalProfile: CharacterPsychologicalProfile;
  developmentProfile: CharacterDevelopmentProfile;
  appearances: Array<{
    id: string;
    sceneNumber: string;
    heading: string;
    screenplayId: string;
  }>;
}

interface RelationshipItem {
  id: string;
  sourceCharacterId: string;
  targetCharacterId: string;
  relationshipType: string;
  customLabel: string;
  description: string;
  isBidirectional: boolean;
  sourceCharacter: { id: string; name: string; role: string };
  targetCharacter: { id: string; name: string; role: string };
}

export function CharactersPanel({ projectId }: { projectId: string }) {
  const { dict } = useI18n();
  const [characters, setCharacters] = useState<CharacterItem[]>([]);
  const [universeChars, setUniverseChars] = useState<
    Array<{ id: string; name: string; role: string; universeTag: string }>
  >([]);
  const [relationships, setRelationships] = useState<RelationshipItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dossierTab, setDossierTab] = useState<
    "basic" | "physical" | "psychological" | "development" | "appearances"
  >("basic");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Quick create character
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState("protagonist");
  const [linkUniverseId, setLinkUniverseId] = useState("");

  // Editable selected character state
  const [draft, setDraft] = useState<CharacterItem | null>(null);

  // Relationship form
  const [relSource, setRelSource] = useState("");
  const [relTarget, setRelTarget] = useState("");
  const [relType, setRelType] = useState("friendship");
  const [relCustomLabel, setRelCustomLabel] = useState("");
  const [relDesc, setRelDesc] = useState("");
  const [relBidirectional, setRelBidirectional] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, rRes] = await Promise.all([
        fetch(`/api/projects/${projectId}/characters`),
        fetch(`/api/projects/${projectId}/relationships`),
      ]);
      if (cRes.ok) {
        const cData = await cRes.json();
        const list: CharacterItem[] = cData.characters || [];
        setCharacters(list);
        setUniverseChars(cData.universeCharacters || []);
        setSelectedId((prev) =>
          prev && list.some((c) => c.id === prev) ? prev : list[0]?.id ?? null
        );
      }
      if (rRes.ok) {
        const rData = await rRes.json();
        setRelationships(rData.relationships || []);
      }
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    const found = characters.find((c) => c.id === selectedId) ?? null;
    setDraft(found ? structuredClone(found) : null);
  }, [selectedId, characters]);

  async function handleCreateCharacter(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    const res = await fetch(`/api/projects/${projectId}/characters`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newName.trim(), role: newRole.trim() }),
    });
    if (res.ok) {
      const { character } = await res.json();
      setNewName("");
      await loadAll();
      setSelectedId(character.id);
    }
  }

  async function handleLinkUniverse() {
    if (!linkUniverseId) return;
    const res = await fetch(`/api/projects/${projectId}/characters`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ linkExistingCharacterId: linkUniverseId }),
    });
    if (res.ok) {
      setLinkUniverseId("");
      await loadAll();
    }
  }

  async function handleSaveCharacter(e: React.FormEvent) {
    e.preventDefault();
    if (!draft) return;
    setSaving(true);
    try {
      const res = await fetch(
        `/api/projects/${projectId}/characters/${draft.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: draft.name,
            nickname: draft.nickname,
            age: draft.age,
            gender: draft.gender,
            occupation: draft.occupation,
            role: draft.role,
            species: draft.species,
            firstAppearance: draft.firstAppearance,
            avatarAttachmentId: draft.avatarAttachmentId,
            isUniverseShared: draft.isUniverseShared,
            universeTag: draft.universeTag,
            physicalProfile: draft.physicalProfile,
            psychologicalProfile: draft.psychologicalProfile,
            developmentProfile: draft.developmentProfile,
          }),
        }
      );
      if (res.ok) {
        await loadAll();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !draft) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("projectId", projectId);
    fd.append("characterId", draft.id);
    const up = await fetch("/api/attachments", { method: "POST", body: fd });
    if (up.ok) {
      const { attachment } = await up.json();
      setDraft({ ...draft, avatarAttachmentId: attachment.id });
    }
  }

  async function handleDeleteCharacter(id: string) {
    const res = await fetch(`/api/projects/${projectId}/characters/${id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await loadAll();
    }
  }

  async function handleCreateRelationship(e: React.FormEvent) {
    e.preventDefault();
    const src = relSource || characters[0]?.id;
    const tgt = relTarget || characters[1]?.id;
    if (!src || !tgt || src === tgt) return;
    const res = await fetch(`/api/projects/${projectId}/relationships`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sourceCharacterId: src,
        targetCharacterId: tgt,
        relationshipType: relType,
        customLabel: relCustomLabel.trim(),
        description: relDesc.trim(),
        isBidirectional: relBidirectional,
      }),
    });
    if (res.ok) {
      setRelCustomLabel("");
      setRelDesc("");
      await loadAll();
    }
  }

  async function handleDeleteRelationship(relId: string) {
    const res = await fetch(
      `/api/projects/${projectId}/relationships/${relId}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      await loadAll();
    }
  }

  if (loading) {
    return (
      <div className="text-sm text-[var(--text-muted)]">{dict.common.loading}</div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left Character Roster */}
        <div className="space-y-3 lg:col-span-4">
          <form
            onSubmit={handleCreateCharacter}
            className="space-y-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
          >
            <Input
              placeholder={dict.story.characters.name}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
                placeholder={dict.story.characters.role}
                className="h-8 min-w-0 flex-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-xs"
              />
              <Button type="submit" size="sm" variant="primary">
                <Plus className="h-3.5 w-3.5" />
                {dict.story.characters.newCharacter}
              </Button>
            </div>
          </form>

          {universeChars.length > 0 && (
            <div className="flex gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
              <Select
                value={linkUniverseId}
                onChange={(e) => setLinkUniverseId(e.target.value)}
              >
                <option value="">{dict.story.characters.linkFromUniverse}</option>
                {universeChars.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} {u.universeTag ? `(${u.universeTag})` : ""}
                  </option>
                ))}
              </Select>
              <Button
                size="sm"
                variant="secondary"
                onClick={handleLinkUniverse}
                disabled={!linkUniverseId}
              >
                <Link2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}

          <div className="space-y-1.5">
            {characters.map((ch) => (
              <div
                key={ch.id}
                onClick={() => setSelectedId(ch.id)}
                className={`flex items-center justify-between gap-2 rounded-md border p-3 cursor-pointer transition-colors ${
                  ch.id === selectedId
                    ? "border-[var(--accent-primary)] bg-[var(--accent-soft)]/50"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-[var(--text-primary)]">
                    {ch.name}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {ch.role} · {ch.appearances.length} scenes
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteCharacter(ch.id);
                  }}
                  className="rounded p-1 text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Right Character 4-Tab Dossier */}
        <div className="lg:col-span-8">
          {!draft ? (
            <div className="rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-10 text-center text-xs text-[var(--text-muted)]">
              <Users className="mx-auto mb-2 h-6 w-6" />
              {dict.story.characters.title}
            </div>
          ) : (
            <form
              onSubmit={handleSaveCharacter}
              className="space-y-4 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
            >
              <div className="flex flex-wrap gap-1 border-b border-[var(--border-subtle)] pb-2">
                {(
                  [
                    ["basic", dict.story.characters.dossierTabs.basic],
                    ["physical", dict.story.characters.dossierTabs.physical],
                    ["psychological", dict.story.characters.dossierTabs.psychological],
                    ["development", dict.story.characters.dossierTabs.development],
                    [
                      "appearances",
                      `${dict.story.characters.dossierTabs.appearances} (${draft.appearances.length})`,
                    ],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setDossierTab(k)}
                    className={`rounded px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                      dossierTab === k
                        ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {dossierTab === "basic" && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-4">
                    {draft.avatarAttachmentId && (
                      <img
                        src={`/api/attachments/${draft.avatarAttachmentId}`}
                        alt={draft.name}
                        className="h-16 w-16 rounded-md border border-[var(--border-subtle)] object-cover"
                      />
                    )}
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-muted)]">
                      <ImagePlus className="h-3.5 w-3.5" />
                      {dict.story.characters.avatar}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleAvatarUpload}
                      />
                    </label>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      label={dict.story.characters.name}
                      required
                      value={draft.name}
                      onChange={(e) =>
                        setDraft({ ...draft, name: e.target.value })
                      }
                    />
                    <Input
                      label={dict.story.characters.nickname}
                      value={draft.nickname}
                      onChange={(e) =>
                        setDraft({ ...draft, nickname: e.target.value })
                      }
                    />
                    <Input
                      label={dict.story.characters.age}
                      value={draft.age}
                      onChange={(e) =>
                        setDraft({ ...draft, age: e.target.value })
                      }
                    />
                    <Input
                      label={dict.story.characters.gender}
                      value={draft.gender}
                      onChange={(e) =>
                        setDraft({ ...draft, gender: e.target.value })
                      }
                    />
                    <Input
                      label={dict.story.characters.occupation}
                      value={draft.occupation}
                      onChange={(e) =>
                        setDraft({ ...draft, occupation: e.target.value })
                      }
                    />
                    <Input
                      label={dict.story.characters.role}
                      value={draft.role}
                      onChange={(e) =>
                        setDraft({ ...draft, role: e.target.value })
                      }
                    />
                    <Input
                      label={dict.story.characters.species}
                      value={draft.species}
                      onChange={(e) =>
                        setDraft({ ...draft, species: e.target.value })
                      }
                    />
                    <Input
                      label={dict.story.characters.firstAppearance}
                      value={draft.firstAppearance}
                      onChange={(e) =>
                        setDraft({ ...draft, firstAppearance: e.target.value })
                      }
                    />
                  </div>

                  <div className="grid gap-3 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 sm:grid-cols-2">
                    <label className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={draft.isUniverseShared}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            isUniverseShared: e.target.checked,
                          })
                        }
                      />
                      {dict.story.characters.shareInUniverse}
                    </label>
                    <Input
                      label={dict.story.characters.universeTag}
                      value={draft.universeTag}
                      onChange={(e) =>
                        setDraft({ ...draft, universeTag: e.target.value })
                      }
                    />
                  </div>
                </div>
              )}

              {dossierTab === "physical" && (
                <div className="space-y-3">
                  <Textarea
                    label={dict.story.characters.appearance}
                    rows={3}
                    value={draft.physicalProfile.appearance}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        physicalProfile: {
                          ...draft.physicalProfile,
                          appearance: e.target.value,
                        },
                      })
                    }
                  />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      label={dict.story.characters.height}
                      value={draft.physicalProfile.height}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          physicalProfile: {
                            ...draft.physicalProfile,
                            height: e.target.value,
                          },
                        })
                      }
                    />
                    <Input
                      label={dict.story.characters.bodyType}
                      value={draft.physicalProfile.bodyType}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          physicalProfile: {
                            ...draft.physicalProfile,
                            bodyType: e.target.value,
                          },
                        })
                      }
                    />
                    <Input
                      label={dict.story.characters.hair}
                      value={draft.physicalProfile.hair}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          physicalProfile: {
                            ...draft.physicalProfile,
                            hair: e.target.value,
                          },
                        })
                      }
                    />
                    <Input
                      label={dict.story.characters.eyes}
                      value={draft.physicalProfile.eyes}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          physicalProfile: {
                            ...draft.physicalProfile,
                            eyes: e.target.value,
                          },
                        })
                      }
                    />
                  </div>
                  <Textarea
                    label={dict.story.characters.distinctiveFeatures}
                    rows={2}
                    value={draft.physicalProfile.distinctiveFeatures}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        physicalProfile: {
                          ...draft.physicalProfile,
                          distinctiveFeatures: e.target.value,
                        },
                      })
                    }
                  />
                  <Textarea
                    label={dict.story.characters.clothingStyle}
                    rows={2}
                    value={draft.physicalProfile.clothingStyle}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        physicalProfile: {
                          ...draft.physicalProfile,
                          clothingStyle: e.target.value,
                        },
                      })
                    }
                  />
                </div>
              )}

              {dossierTab === "psychological" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Textarea
                    label={dict.story.characters.personality}
                    rows={2}
                    value={draft.psychologicalProfile.personality}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        psychologicalProfile: {
                          ...draft.psychologicalProfile,
                          personality: e.target.value,
                        },
                      })
                    }
                  />
                  <Textarea
                    label={dict.story.characters.strengths}
                    rows={2}
                    value={draft.psychologicalProfile.strengths}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        psychologicalProfile: {
                          ...draft.psychologicalProfile,
                          strengths: e.target.value,
                        },
                      })
                    }
                  />
                  <Textarea
                    label={dict.story.characters.weaknesses}
                    rows={2}
                    value={draft.psychologicalProfile.weaknesses}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        psychologicalProfile: {
                          ...draft.psychologicalProfile,
                          weaknesses: e.target.value,
                        },
                      })
                    }
                  />
                  <Textarea
                    label={dict.story.characters.fears}
                    rows={2}
                    value={draft.psychologicalProfile.fears}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        psychologicalProfile: {
                          ...draft.psychologicalProfile,
                          fears: e.target.value,
                        },
                      })
                    }
                  />
                  <Textarea
                    label={dict.story.characters.desires}
                    rows={2}
                    value={draft.psychologicalProfile.desires}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        psychologicalProfile: {
                          ...draft.psychologicalProfile,
                          desires: e.target.value,
                        },
                      })
                    }
                  />
                  <Textarea
                    label={dict.story.characters.needs}
                    rows={2}
                    value={draft.psychologicalProfile.needs}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        psychologicalProfile: {
                          ...draft.psychologicalProfile,
                          needs: e.target.value,
                        },
                      })
                    }
                  />
                  <Textarea
                    label={dict.story.characters.beliefs}
                    rows={2}
                    value={draft.psychologicalProfile.beliefs}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        psychologicalProfile: {
                          ...draft.psychologicalProfile,
                          beliefs: e.target.value,
                        },
                      })
                    }
                  />
                  <Textarea
                    label={dict.story.characters.values}
                    rows={2}
                    value={draft.psychologicalProfile.values}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        psychologicalProfile: {
                          ...draft.psychologicalProfile,
                          values: e.target.value,
                        },
                      })
                    }
                  />
                  <Textarea
                    label={dict.story.characters.internalConflict}
                    rows={2}
                    value={draft.psychologicalProfile.internalConflict}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        psychologicalProfile: {
                          ...draft.psychologicalProfile,
                          internalConflict: e.target.value,
                        },
                      })
                    }
                  />
                  <Textarea
                    label={dict.story.characters.externalConflict}
                    rows={2}
                    value={draft.psychologicalProfile.externalConflict}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        psychologicalProfile: {
                          ...draft.psychologicalProfile,
                          externalConflict: e.target.value,
                        },
                      })
                    }
                  />
                </div>
              )}

              {dossierTab === "development" && (
                <div className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Textarea
                      label={dict.story.characters.background}
                      rows={3}
                      value={draft.developmentProfile.background}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          developmentProfile: {
                            ...draft.developmentProfile,
                            background: e.target.value,
                          },
                        })
                      }
                    />
                    <Textarea
                      label={dict.story.characters.motivation}
                      rows={3}
                      value={draft.developmentProfile.motivation}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          developmentProfile: {
                            ...draft.developmentProfile,
                            motivation: e.target.value,
                          },
                        })
                      }
                    />
                  </div>
                  <Textarea
                    label={dict.story.characters.backstory}
                    rows={3}
                    value={draft.developmentProfile.backstory}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        developmentProfile: {
                          ...draft.developmentProfile,
                          backstory: e.target.value,
                        },
                      })
                    }
                  />
                  <Textarea
                    label={dict.story.characters.characterArc}
                    rows={3}
                    value={draft.developmentProfile.characterArc}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        developmentProfile: {
                          ...draft.developmentProfile,
                          characterArc: e.target.value,
                        },
                      })
                    }
                  />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Textarea
                      label={dict.story.characters.majorDecisions}
                      rows={2}
                      value={draft.developmentProfile.majorDecisions}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          developmentProfile: {
                            ...draft.developmentProfile,
                            majorDecisions: e.target.value,
                          },
                        })
                      }
                    />
                    <Textarea
                      label={dict.story.characters.turningPoints}
                      rows={2}
                      value={draft.developmentProfile.turningPoints}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          developmentProfile: {
                            ...draft.developmentProfile,
                            turningPoints: e.target.value,
                          },
                        })
                      }
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Textarea
                      label={dict.story.characters.relationshipsSummary}
                      rows={2}
                      value={draft.developmentProfile.relationshipsSummary}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          developmentProfile: {
                            ...draft.developmentProfile,
                            relationshipsSummary: e.target.value,
                          },
                        })
                      }
                    />
                    <Textarea
                      label={dict.story.characters.finalState}
                      rows={2}
                      value={draft.developmentProfile.finalState}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          developmentProfile: {
                            ...draft.developmentProfile,
                            finalState: e.target.value,
                          },
                        })
                      }
                    />
                  </div>
                </div>
              )}

              {dossierTab === "appearances" && (
                <div className="space-y-2">
                  <div className="text-xs font-medium text-[var(--text-secondary)]">
                    {dict.story.characters.sceneAppearances}
                  </div>
                  {draft.appearances.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      {dict.story.characters.noAppearances}
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {draft.appearances.map((sc) => (
                        <Link
                          key={sc.id}
                          href={`/projects/${projectId}/screenplay/${sc.screenplayId}`}
                          className="flex items-center justify-between rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs hover:border-[var(--accent-primary)]"
                        >
                          <span className="font-medium">
                            #{sc.sceneNumber} · {sc.heading || "Untitled"}
                          </span>
                          <span className="text-[var(--accent-primary)]">
                            {dict.common.open}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {dossierTab !== "appearances" && (
                <div className="flex justify-end pt-2">
                  <Button type="submit" variant="primary" disabled={saving}>
                    <Save className="h-3.5 w-3.5" />
                    {saving ? dict.common.saving : dict.common.save}
                  </Button>
                </div>
              )}
            </form>
          )}
        </div>
      </div>

      {/* Relationships & Interactive Diagram */}
      <div className="space-y-4 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
          {dict.story.characters.relationshipsTitle}
        </h3>

        {characters.length >= 2 && (
          <form
            onSubmit={handleCreateRelationship}
            className="grid gap-3 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 sm:grid-cols-12"
          >
            <div className="sm:col-span-3">
              <Select
                label={dict.story.characters.sourceChar}
                value={relSource || characters[0]?.id || ""}
                onChange={(e) => setRelSource(e.target.value)}
              >
                {characters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="sm:col-span-3">
              <Select
                label={dict.story.characters.targetChar}
                value={relTarget || characters[1]?.id || ""}
                onChange={(e) => setRelTarget(e.target.value)}
              >
                {characters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="sm:col-span-3">
              <Select
                label={dict.story.characters.relType}
                value={relType}
                onChange={(e) => setRelType(e.target.value)}
              >
                {RELATIONSHIP_TYPES.map((rt) => (
                  <option key={rt} value={rt}>
                    {dict.story.characters.relTypes[rt]}
                  </option>
                ))}
              </Select>
            </div>
            <div className="sm:col-span-3">
              <Input
                label={dict.story.characters.customLabel}
                value={relCustomLabel}
                onChange={(e) => setRelCustomLabel(e.target.value)}
              />
            </div>
            <div className="sm:col-span-7">
              <Input
                label={dict.story.characters.relDescription}
                value={relDesc}
                onChange={(e) => setRelDesc(e.target.value)}
              />
            </div>
            <div className="flex items-end sm:col-span-3">
              <label className="flex h-9 items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={relBidirectional}
                  onChange={(e) => setRelBidirectional(e.target.checked)}
                />
                {dict.story.characters.bidirectional}
              </label>
            </div>
            <div className="flex items-end sm:col-span-2">
              <Button type="submit" variant="primary" className="w-full">
                <Plus className="h-3.5 w-3.5" />
                {dict.common.create}
              </Button>
            </div>
          </form>
        )}

        {characters.length > 0 && (
          <CharacterRelationshipGraph
            characters={characters}
            relationships={relationships}
            onSelectCharacter={setSelectedId}
          />
        )}

        {relationships.length > 0 && (
          <div className="divide-y divide-[var(--border-subtle)] rounded border border-[var(--border-subtle)]">
            {relationships.map((rel) => (
              <div
                key={rel.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <span className="font-semibold">
                    {rel.sourceCharacter.name}
                  </span>{" "}
                  {rel.isBidirectional ? "↔" : "→"}{" "}
                  <span className="font-semibold">
                    {rel.targetCharacter.name}
                  </span>{" "}
                  <Badge tone="accent" className="ml-1.5">
                    {rel.customLabel ||
                      dict.story.characters.relTypes[
                        rel.relationshipType as keyof typeof dict.story.characters.relTypes
                      ] ||
                      rel.relationshipType}
                  </Badge>
                  {rel.description && (
                    <span className="ml-2 text-[var(--text-secondary)]">
                      {rel.description}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteRelationship(rel.id)}
                  className="rounded p-1 text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
