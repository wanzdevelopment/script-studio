import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ImagePlus,
  Link2,
  Plus,
  Save,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import type {
  CharacterDetailDto,
  ProjectCharactersHubDto,
} from "@shared/contracts/character-continuity.contract";
import {
  CHARACTER_ROLES,
  RELATIONSHIP_TYPES,
  type RelationshipType,
} from "@shared/domain/story-templates";
import { desktopApi, readFileAsBase64 } from "@renderer/api/client";
import { Badge } from "@renderer/components/ui/Badge";
import { Button } from "@renderer/components/ui/Button";
import { Input, Select, Textarea } from "@renderer/components/ui/FormFields";
import { ConfirmDialog } from "@renderer/components/ui/Modal";
import { useI18n } from "@renderer/providers/I18nProvider";
import { CharacterRelationshipGraph } from "./CharacterRelationshipGraph";

type DossierTab =
  | "basic"
  | "physical"
  | "psychological"
  | "development"
  | "appearances";

export function CharactersPanel({ projectId }: { projectId: string }) {
  const { dict } = useI18n();
  const [hub, setHub] = useState<ProjectCharactersHubDto | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dossierTab, setDossierTab] = useState<DossierTab>("basic");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState("protagonist");
  const [linkUniverseId, setLinkUniverseId] = useState("");

  const [draft, setDraft] = useState<CharacterDetailDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CharacterDetailDto | null>(
    null
  );

  // Relationship creation state
  const [relSource, setRelSource] = useState("");
  const [relTarget, setRelTarget] = useState("");
  const [relType, setRelType] = useState<RelationshipType>("friendship");
  const [relCustomLabel, setRelCustomLabel] = useState("");
  const [relDesc, setRelDesc] = useState("");
  const [relBidirectional, setRelBidirectional] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const data = await desktopApi.characters.listProject(projectId);
      setHub(data);
      setSelectedId((prev) =>
        prev && data.characters.some((c) => c.id === prev)
          ? prev
          : data.characters[0]?.id ?? null
      );
      if (data.characters.length >= 2) {
        setRelSource((s) => s || data.characters[0].id);
        setRelTarget((t) => t || data.characters[1].id);
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    const found = hub?.characters.find((c) => c.id === selectedId) ?? null;
    setDraft(found ? structuredClone(found) : null);
  }, [selectedId, hub]);

  async function handleCreateCharacter(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    setNotice(null);
    try {
      const created = await desktopApi.characters.create({
        projectId,
        name: newName.trim(),
        role: newRole.trim(),
      });
      setNewName("");
      await loadAll();
      setSelectedId(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleLinkUniverse() {
    if (!linkUniverseId) return;
    setBusy(true);
    try {
      const linked = await desktopApi.characters.create({
        projectId,
        linkExistingCharacterId: linkUniverseId,
      });
      setLinkUniverseId("");
      await loadAll();
      setSelectedId(linked.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveCharacter(e: React.FormEvent) {
    e.preventDefault();
    if (!draft) return;
    setBusy(true);
    setNotice(null);
    try {
      await desktopApi.characters.update({
        projectId,
        id: draft.id,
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
      });
      await loadAll();
      setNotice(dict.common.saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !draft) return;
    setBusy(true);
    try {
      const base64Data = await readFileAsBase64(file);
      const uploaded = await desktopApi.attachments.upload({
        fileName: file.name,
        mimeType: file.type,
        base64Data,
        projectId,
        characterId: draft.id,
      });
      const updated = await desktopApi.characters.update({
        projectId,
        id: draft.id,
        avatarAttachmentId: uploaded.id,
      });
      setDraft(updated);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  async function confirmDeleteCharacter() {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await desktopApi.characters.delete(projectId, deleteTarget.id);
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateRelationship(e: React.FormEvent) {
    e.preventDefault();
    const chars = hub?.characters ?? [];
    const src = relSource || chars[0]?.id;
    const tgt = relTarget || chars[1]?.id;
    if (!src || !tgt || src === tgt) return;
    setBusy(true);
    try {
      await desktopApi.characters.createRelationship({
        projectId,
        sourceCharacterId: src,
        targetCharacterId: tgt,
        relationshipType: relType,
        customLabel: relCustomLabel.trim(),
        description: relDesc.trim(),
        isBidirectional: relBidirectional,
      });
      setRelCustomLabel("");
      setRelDesc("");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  if (loading || !hub) {
    return (
      <div className="p-4 text-sm text-[var(--text-muted)]">
        {dict.common.loading}
      </div>
    );
  }

  const filteredChars = hub.characters.filter((c) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.nickname.toLowerCase().includes(q) ||
      c.role.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {error && (
        <div
          className="rounded-lg border px-4 py-2 text-xs"
          style={{
            borderColor: "var(--status-danger)",
            backgroundColor: "var(--status-danger-bg)",
            color: "var(--status-danger)",
          }}
        >
          {error}
        </div>
      )}
      {notice && (
        <div
          className="rounded-lg border px-4 py-2 text-xs"
          style={{
            borderColor: "var(--status-saved)",
            backgroundColor: "var(--status-saved-bg)",
            color: "var(--status-saved)",
          }}
        >
          {notice}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left Character Roster */}
        <div className="space-y-3 lg:col-span-4">
          <form
            onSubmit={(e) => void handleCreateCharacter(e)}
            className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5"
          >
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              {dict.story.characters.newCharacter}
            </div>
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={dict.story.characters.name}
              required
            />
            <div className="flex gap-2">
              <Select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
                className="flex-1"
              >
                {CHARACTER_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {dict.story.characters.roles[r]}
                  </option>
                ))}
              </Select>
              <Button
                type="submit"
                size="sm"
                disabled={busy || !newName.trim()}
              >
                <Plus className="h-3.5 w-3.5" />
                {dict.common.create}
              </Button>
            </div>
          </form>

          {hub.universeCharacters.length > 0 && (
            <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <Link2 className="h-3.5 w-3.5" />
                <span>{dict.story.characters.linkFromUniverse}</span>
              </div>
              <div className="flex gap-2">
                <Select
                  value={linkUniverseId}
                  onChange={(e) => setLinkUniverseId(e.target.value)}
                  className="flex-1"
                >
                  <option value="">--</option>
                  {hub.universeCharacters.map((uc) => (
                    <option key={uc.id} value={uc.id}>
                      {uc.name}
                      {uc.universeTag ? ` (${uc.universeTag})` : ""}
                    </option>
                  ))}
                </Select>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={busy || !linkUniverseId}
                  onClick={() => void handleLinkUniverse()}
                >
                  <Link2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={dict.common.search}
                className="h-8 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-8 pr-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            <div className="max-h-[420px] space-y-1.5 overflow-y-auto">
              {filteredChars.length === 0 ? (
                <p className="p-3 text-center text-xs text-[var(--text-muted)]">
                  {dict.common.noResults}
                </p>
              ) : (
                filteredChars.map((ch) => {
                  const selected = ch.id === selectedId;
                  return (
                    <div
                      key={ch.id}
                      onClick={() => setSelectedId(ch.id)}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border p-2.5 text-xs transition-colors ${
                        selected
                          ? "border-[var(--accent-primary)] bg-[var(--accent-soft)]/50"
                          : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {ch.avatarAssetUrl ? (
                          <img
                            src={ch.avatarAssetUrl}
                            alt={ch.name}
                            className="h-8 w-8 shrink-0 rounded-full border border-[var(--border-subtle)] object-cover"
                          />
                        ) : (
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--bg-muted)] text-[var(--text-muted)]">
                            <Users className="h-3.5 w-3.5" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-[var(--text-primary)]">
                            {ch.name}
                          </div>
                          <div className="flex flex-wrap items-center gap-1 text-[10px] text-[var(--text-muted)]">
                            <span>
                              {dict.story.characters.roles[
                                ch.role as keyof typeof dict.story.characters.roles
                              ] ?? ch.role}
                            </span>
                            {ch.isLinkedFromOtherProject && (
                              <Badge tone="accent">Universe</Badge>
                            )}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTarget(ch);
                        }}
                        title={
                          ch.isLinkedFromOtherProject
                            ? dict.story.characters.unlinkFromProject
                            : dict.common.delete
                        }
                        className="cursor-pointer rounded p-1 text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right Character Dossier */}
        <div className="lg:col-span-8">
          {!draft ? (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-muted)]">
              {dict.story.characters.title}
            </div>
          ) : (
            <form
              onSubmit={(e) => void handleSaveCharacter(e)}
              className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
                <div className="flex items-center gap-3">
                  {draft.avatarAssetUrl ? (
                    <img
                      src={draft.avatarAssetUrl}
                      alt={draft.name}
                      className="h-12 w-12 rounded-full border border-[var(--border-subtle)] object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--bg-muted)] text-[var(--text-muted)]">
                      <Users className="h-5 w-5" />
                    </div>
                  )}
                  <div>
                    <h3 className="text-base font-semibold text-[var(--text-primary)]">
                      {draft.name}
                    </h3>
                    <div className="text-xs text-[var(--text-muted)]">
                      {draft.appearances.length} scenes ·{" "}
                      {draft.isUniverseShared ? draft.universeTag || "Shared Universe" : "Project Local"}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)]">
                    <ImagePlus className="h-3.5 w-3.5" />
                    <span>{dict.story.characters.avatar}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => void handleAvatarUpload(e)}
                    />
                  </label>
                  {draft.avatarAttachmentId && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          avatarAttachmentId: null,
                          avatarAssetUrl: null,
                        })
                      }
                    >
                      {dict.story.characters.avatarRemove}
                    </Button>
                  )}
                  <Button type="submit" size="sm" disabled={busy}>
                    <Save className="h-3.5 w-3.5" />
                    {dict.common.save}
                  </Button>
                </div>
              </div>

              {/* Dossier Tabs */}
              <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-subtle)] pb-2">
                {(
                  [
                    "basic",
                    "physical",
                    "psychological",
                    "development",
                    "appearances",
                  ] as const
                ).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setDossierTab(t)}
                    className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium ${
                      dossierTab === t
                        ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                        : "bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                    }`}
                  >
                    {dict.story.characters.dossierTabs[t]}
                  </button>
                ))}
              </div>

              {dossierTab === "basic" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    label={dict.story.characters.name}
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    required
                  />
                  <Input
                    label={dict.story.characters.nickname}
                    value={draft.nickname}
                    onChange={(e) =>
                      setDraft({ ...draft, nickname: e.target.value })
                    }
                  />
                  <Select
                    label={dict.story.characters.role}
                    value={draft.role}
                    onChange={(e) => setDraft({ ...draft, role: e.target.value })}
                  >
                    {CHARACTER_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {dict.story.characters.roles[r]}
                      </option>
                    ))}
                  </Select>
                  <Input
                    label={dict.story.characters.occupation}
                    value={draft.occupation}
                    onChange={(e) =>
                      setDraft({ ...draft, occupation: e.target.value })
                    }
                  />
                  <Input
                    label={dict.story.characters.age}
                    value={draft.age}
                    onChange={(e) => setDraft({ ...draft, age: e.target.value })}
                  />
                  <Input
                    label={dict.story.characters.gender}
                    value={draft.gender}
                    onChange={(e) =>
                      setDraft({ ...draft, gender: e.target.value })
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
                  <div className="sm:col-span-2 flex flex-wrap items-center gap-4 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                    <label className="flex items-center gap-2 text-xs text-[var(--text-primary)]">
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
                    {draft.isUniverseShared && (
                      <div className="min-w-[200px] flex-1">
                        <Input
                          placeholder={dict.story.characters.universeTag}
                          value={draft.universeTag}
                          onChange={(e) =>
                            setDraft({ ...draft, universeTag: e.target.value })
                          }
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {dossierTab === "physical" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <Textarea
                      label={dict.story.characters.appearance}
                      rows={2}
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
                  </div>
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
                  <div className="sm:col-span-2">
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
                  </div>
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
                </div>
              )}

              {dossierTab === "development" && (
                <div className="grid gap-3 sm:grid-cols-2">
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
                  <Textarea
                    label={dict.story.characters.finalState}
                    rows={3}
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
              )}

              {dossierTab === "appearances" && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--text-secondary)]">
                    {dict.story.characters.sceneAppearances}
                  </div>
                  {draft.appearances.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      {dict.story.characters.noAppearances}
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {draft.appearances.map((ap) => (
                        <Link
                          key={ap.sceneId}
                          to={`/projects/${projectId}/screenplay/${ap.screenplayId}`}
                          className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs hover:border-[var(--accent-primary)]"
                        >
                          <span className="font-medium text-[var(--text-primary)]">
                            #{ap.sceneNumber} · {ap.heading}
                          </span>
                          <span className="text-[var(--text-muted)]">
                            {ap.screenplayTitle}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </form>
          )}
        </div>
      </div>

      {/* Interactive Relationship Graph + Management */}
      <div className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="text-sm font-semibold text-[var(--text-primary)]">
          {dict.story.characters.relationshipsTitle}
        </div>

        <CharacterRelationshipGraph
          characters={hub.characters.map((c) => ({
            id: c.id,
            name: c.name,
            role: c.role,
          }))}
          relationships={hub.relationships}
          onSelectCharacter={(cid) => setSelectedId(cid)}
        />

        {hub.characters.length >= 2 && (
          <form
            onSubmit={(e) => void handleCreateRelationship(e)}
            className="grid gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 sm:grid-cols-5"
          >
            <Select
              label={dict.story.characters.sourceChar}
              value={relSource}
              onChange={(e) => setRelSource(e.target.value)}
            >
              {hub.characters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select
              label={dict.story.characters.targetChar}
              value={relTarget}
              onChange={(e) => setRelTarget(e.target.value)}
            >
              {hub.characters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select
              label={dict.story.characters.relType}
              value={relType}
              onChange={(e) => setRelType(e.target.value as RelationshipType)}
            >
              {RELATIONSHIP_TYPES.map((rt) => (
                <option key={rt} value={rt}>
                  {dict.story.characters.relTypes[rt]}
                </option>
              ))}
            </Select>
            <Input
              label={dict.story.characters.customLabel}
              value={relCustomLabel}
              onChange={(e) => setRelCustomLabel(e.target.value)}
            />
            <div className="flex flex-col justify-end gap-1.5">
              <label className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={relBidirectional}
                  onChange={(e) => setRelBidirectional(e.target.checked)}
                />
                {dict.story.characters.bidirectional}
              </label>
              <Button
                type="submit"
                size="sm"
                disabled={busy || relSource === relTarget}
              >
                <Plus className="h-3.5 w-3.5" />
                {dict.story.characters.addRelationship}
              </Button>
            </div>
          </form>
        )}

        {hub.relationships.length > 0 && (
          <div className="space-y-1.5">
            {hub.relationships.map((rel) => (
              <div
                key={rel.id}
                className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">
                    {rel.sourceCharacter.name}
                  </span>
                  <span className="text-[var(--text-muted)]">
                    {rel.isBidirectional ? "↔" : "→"}
                  </span>
                  <span className="font-semibold">
                    {rel.targetCharacter.name}
                  </span>
                  <Badge tone="neutral">
                    {rel.customLabel ||
                      dict.story.characters.relTypes[rel.relationshipType]}
                  </Badge>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    void desktopApi.characters
                      .deleteRelationship(projectId, rel.id)
                      .then(loadAll)
                  }
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={
          deleteTarget?.isLinkedFromOtherProject
            ? dict.story.characters.unlinkFromProject
            : dict.common.delete
        }
        message={deleteTarget?.name ?? ""}
        confirmLabel={dict.common.delete}
        cancelLabel={dict.common.cancel}
        danger
        busy={busy}
        onConfirm={() => void confirmDeleteCharacter()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
