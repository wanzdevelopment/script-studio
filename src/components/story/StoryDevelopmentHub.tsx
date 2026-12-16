"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Film } from "lucide-react";
import {
  AppShell,
  type AppShellUser,
  type AppShellWorkspace,
} from "@/components/layout/AppShell";
import { useI18n } from "@/components/providers/I18nProvider";
import { Button } from "@/components/ui/Button";
import { BeatSheetPanel } from "./BeatSheetPanel";
import { CharactersPanel } from "./CharactersPanel";
import { LoglineSynopsisPanel } from "./LoglineSynopsisPanel";
import { NotesResearchPanel } from "./NotesResearchPanel";
import { StoryBiblePanel } from "./StoryBiblePanel";
import { StoryStructurePanel } from "./StoryStructurePanel";
import { TimelinePanel } from "./TimelinePanel";

type StoryTabKey =
  | "logline"
  | "bible"
  | "characters"
  | "structure"
  | "beats"
  | "timeline"
  | "notes";

export function StoryDevelopmentHub({
  user,
  workspace,
  project,
  primaryScreenplayId,
  initialTab = "logline",
}: {
  user: AppShellUser;
  workspace: AppShellWorkspace;
  project: { id: string; title: string };
  primaryScreenplayId: string | null;
  initialTab?: StoryTabKey;
}) {
  const { dict } = useI18n();
  const [activeTab, setActiveTab] = useState<StoryTabKey>(initialTab);

  const tabs: Array<[StoryTabKey, string]> = [
    ["logline", dict.story.tabs.loglineSynopsis],
    ["bible", dict.story.tabs.storyBible],
    ["characters", dict.story.tabs.characters],
    ["structure", dict.story.tabs.structure],
    ["beats", dict.story.tabs.beatSheet],
    ["timeline", dict.story.tabs.timeline],
    ["notes", dict.story.tabs.notes],
  ];

  return (
    <AppShell
      user={user}
      workspace={workspace}
      pageTitle={`${project.title} — ${dict.story.hubTitle}`}
      pageSubtitle={dict.story.hubSubtitle}
      headerActions={
        <div className="flex items-center gap-2">
          {primaryScreenplayId && (
            <Link
              href={`/projects/${project.id}/screenplay/${primaryScreenplayId}`}
            >
              <Button variant="primary" size="sm">
                <Film className="h-3.5 w-3.5" />
                {dict.editor.openEditor}
              </Button>
            </Link>
          )}
          <Link href={`/projects/${project.id}`}>
            <Button variant="ghost" size="sm">
              <ArrowLeft className="h-3.5 w-3.5" />
              {dict.editor.backToProject}
            </Button>
          </Link>
        </div>
      }
    >
      <div className="mb-6 flex flex-wrap gap-1 border-b border-[var(--border-subtle)]">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`border-b-2 px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
              activeTab === key
                ? "border-[var(--accent-primary)] text-[var(--text-primary)]"
                : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === "logline" && <LoglineSynopsisPanel projectId={project.id} />}
      {activeTab === "bible" && <StoryBiblePanel projectId={project.id} />}
      {activeTab === "characters" && <CharactersPanel projectId={project.id} />}
      {activeTab === "structure" && (
        <StoryStructurePanel projectId={project.id} />
      )}
      {activeTab === "beats" && <BeatSheetPanel projectId={project.id} />}
      {activeTab === "timeline" && <TimelinePanel projectId={project.id} />}
      {activeTab === "notes" && <NotesResearchPanel projectId={project.id} />}
    </AppShell>
  );
}
