# Script Studio — System Architecture & Master Design Document

> **Product Identity**: Rebrandable via `src/config/brand.ts` (current working name: **Script Studio**).
> **Core Mandate**: Human-first, zero-AI, writing-first professional screenwriting and story development workspace.

---

## 1. Requirements Analysis

### 1.1 Product Goals
Script Studio is a private, long-term creative workspace built for individual screenwriters, feature film writers, television/web series showrunners, short film authors, and story developers.

### 1.2 Non-Negotiable Core Principles
1. **Human-first**: The writer is the sole creative author.
2. **Zero AI**: No AI generation, rewriting, analysis, suggestions, third-party AI SDKs, or AI-style dashboard widgets anywhere in the system.
3. **Writing-first**: The screenplay editor and writing experience sit at the center of the architecture.
4. **Story-first**: Story development tools (Idea Bank, Logline/Synopsis, Story Bible, Character Database, Structure, Beat Sheet, Timeline, Notes) link directly to scenes and screenplays.
5. **Professional Standards**: Supports both International/Hollywood screenplay standards (US Letter, Courier 12pt, strict margins & pagination) and customizable Vietnamese screenplay standards (without claiming any unofficial template is a nationwide legal mandate).
6. **Non-destructive Editing**: Never overwrite creative drafts silently. Support explicit version snapshots, non-destructive restoration, soft delete with Trash recovery, and local draft recovery.
7. **Data Ownership**: Full local/private database persistence, offline draft caching, and clean export to open/industry formats (`.pdf`, `.fdx`, `.fountain`, `.docx`, `.txt`, and full workspace `.json` archive).

### 1.3 Explicit Non-Goals (Out of Scope)
- No billing, subscriptions, payment gateways, ads, or content marketplaces.
- No public social feeds, community sharing, or third-party data harvesting.
- No enterprise HR, studio employee payroll, or physical production scheduling.

### 1.4 Security & Privacy Requirements
- Password hashing via `bcryptjs` (salted cost 10).
- `HttpOnly`, `SameSite=Lax` signed JWT sessions (`jose`, HS256).
- Strict `workspaceId` ownership enforcement on every API route and attachment download.
- Rate limiting on authentication endpoints (`/api/auth/login`, `/api/auth/register`).
- Input validation with `zod` on all endpoints; XSS-safe React rendering; `X-Content-Type-Options: nosniff` on file downloads.

---

## 2. System & Technical Architecture

### 2.1 Technology Stack
| Layer | Technology | Rationale |
|---|---|---|
| Frontend Framework | Next.js 15 (App Router), React 19, TypeScript | Full-stack type safety, SSR cookie hydration for theme/locale without flicker, clean API routes |
| Styling | Tailwind CSS v4 + CSS Custom Properties | Crisp Editorial Light & Dark design tokens, zero runtime CSS overhead |
| Icons | Lucide React | Minimalist, high-legibility monochrome iconography |
| Validation | Zod | Shared runtime validation for API payloads, settings, and serialized JSON fields |
| ORM | Prisma 6 (`@prisma/client`) | Strong relational modeling across all 25 entities |
| Database | SQLite (`file:./dev.db`) locally / PostgreSQL 16 (`docker-compose.yml`) in cloud | Zero-friction local execution with clean schema parity (validated string enums + JSON strings) |
| Authentication | `bcryptjs` + `jose` | Edge-compatible `middleware.ts` without importing Prisma into Edge runtime |
| File Storage | Private local `STORAGE_DIR` (S3-adaptable interface) | Authenticated streaming via `/api/attachments/[id]`, never publicly exposed in `/public` |

### 2.2 Storage & Offline Draft Recovery Strategy
- **Primary Source of Truth**: Relational database (`Prisma`). The UI never displays `"Saved"` until the HTTP `PATCH`/`POST` request succeeds and is acknowledged by the server.
- **Local Draft Recovery**: Active editors mirror dirty buffers in `localStorage` keyed by entity ID + `updatedAt` timestamp. On reload, browser close, or network reconnection, if a newer un-synced local buffer exists, the writer is offered a non-destructive recovery prompt (`Restore local draft` vs `Discard local draft`).

---

## 3. Database Architecture (25 Core Entities + Relational Join Tables)

### 3.1 Entity-Relationship Overview

```mermaid
erDiagram
    User ||--o{ Workspace : owns
    Workspace ||--o{ Project : contains
    Workspace ||--o{ Idea : stores
    Workspace ||--o{ Character : owns
    Workspace ||--o{ Document : contains
    Workspace ||--o{ Note : contains
    Workspace ||--o{ Attachment : stores
    Workspace ||--o{ Tag : defines

    Project ||--|| ProjectSettings : configures
    Project ||--|| StoryBible : defines
    Project ||--o{ StoryElement : contains
    Project ||--o{ ProjectCharacter : casts
    Character ||--o{ ProjectCharacter : appears_in
    Project ||--o{ CharacterRelationship : maps
    Project ||--o{ StoryStructure : organizes
    Project ||--o{ StoryBeat : sequences
    Project ||--o{ TimelineEvent : tracks
    Project ||--o{ Season : divides
    Season ||--o{ Episode : contains
    Project ||--o{ Screenplay : holds
    Episode ||--o| Screenplay : has
    Screenplay ||--o{ ScreenplayVersion : snapshots
    Screenplay ||--o{ Scene : contains
    Scene ||--o{ ScriptElement : comprises
    Scene ||--o{ SceneCharacter : features
    Character ||--o{ SceneCharacter : speaks_in
    Document ||--o{ DocumentVersion : revisions
    Tag ||--o{ TagRelation : tags
```

### 3.2 Entity Inventory & Integrity Rules
1. **User**: Authentication credentials, `uiLanguage` (`vi|en`), independent `defaultWritingLanguage`, script/paper/font defaults, `theme`, `autosaveIntervalSec`, editor/shortcut/export JSON configs.
2. **Workspace**: Personal root container (`userId` FK Cascade).
3. **Project**: `title`, `projectType` (`feature_film|short_film|tv_series|web_series|tv_movie|documentary|other`), `genre`, `writingLanguage`, `targetMarket`, `scriptFormat` (`international|vietnamese_custom`), `shortDescription`, `logline`, `status` (`idea|in_development|drafting|revising|completed|archived`), `structureType`, `customStructureJson`, `isArchived`, `archivedAt`, `deletedAt`, `lastOpenedAt`. Indexed by `(workspaceId, deletedAt, isArchived)` and `(workspaceId, updatedAt)`.
4. **ProjectSettings**: 1:1 with `Project` (`Cascade`). Stores paper size, font family, size (pt), line height, page margins JSON, scene numbering rule, heading rules, customizable Vietnamese screenplay format configuration, `minutesPerPageEstimate`, and custom elements JSON.
5. **Idea**: Idea Bank records with `coreConcept`, `inspiration`, `genre`, `theme`, `notes`, `isFavorite`, `category`, `convertedProjectId`, soft delete.
6. **StoryBible**: 1:1 with `Project` (`Cascade`). Structured Worldbuilding, Themes, Story Rules, and extensible `customSectionsJson`.
7. **StoryElement**: Granular Story Bible entries (`category`, `title`, `summary`, `content`, `sortOrder`, soft delete).
8. **Character**: Complete character dossier (`physicalProfileJson`, `psychologicalProfileJson`, `developmentProfileJson`, `isUniverseShared`, `universeTag`, soft delete) + `ProjectCharacter` join table.
9. **CharacterRelationship**: Directed or bidirectional relationship edges (`family|friendship|romance|rivalry|enemy|professional|custom`) linking two `Character` records within a `Project`.
10. **StoryStructure**: Pluggable narrative frameworks (`three_act|five_act|heros_journey|save_the_cat|freytag|non_linear|episodic|custom`) with editable `sectionsJson`.
11. **StoryBeat**: Ordered story beats linked optionally to `StoryStructure`, `Episode`, and `Scene`.
12. **TimelineEvent**: Dual-ordered timeline records separating `chronologyOrder` (in-world time) and `narrativeOrder` (telling order), linked optionally to `Scene` and `Episode`.
13. **Season**: TV/Web series season containers (`seasonNumber`, `seasonArc`, soft delete).
14. **Episode**: Season episodes (`episodeNumber`, `mainConflict`, `storyArc`, `status`, soft delete).
15. **Screenplay**: Screenplay metadata, `formatStandard`, `currentVersionId`, real `pageCount`, `wordCount`, `sceneCount`, `estimatedRuntimeMin`, soft delete.
16. **ScreenplayVersion**: Immutable version snapshots (`Draft 1`, `Draft 2`, `Revised Draft`, `Shooting Draft`, `Final Draft`) with `snapshotJson`.
17. **Scene**: Individual scenes (`sceneNumber`, `heading`, `intExt`, `location`, `timeOfDay`, `actLabel`, `sortOrder`) + `SceneCharacter` join table.
18. **ScriptElement**: Atomic screenplay blocks (`scene_heading|action|character|dialogue|parenthetical|transition|shot|general|vi_director_note|vi_custom`), ordered by `(screenplayId, sortOrder)`, keeping content strictly decoupled from presentation styles.
19. **Document** & **DocumentVersion**: Standalone or linked documents across 11 document types (`story_bible`, `character_profiles`, `synopsis`, `treatment`, `outline`, `beat_sheet`, `scene_list`, `research`, `production_notes`, `reference_images`, `custom`) with non-destructive revision history.
20. **Note**: Research & chapter/act/character/scene notes with source URL & citation.
21. **Attachment**: Private uploaded reference images and files stored outside web root.
22. **Tag** & **TagRelation**: Polymorphic workspace-scoped tagging (`(workspaceId, name)` unique).
23. **ExportJob** & **ImportJob**: Auditable history of `.pdf`, `.fdx`, `.fountain`, `.docx`, `.txt` export/import operations.

---

## 4. Module Map & Cross-Module Consistency Matrix

| Source Action | Propagated Consistency Effect |
|---|---|
| Create Project (`feature_film`, `short_film`, etc.) | Creates `ProjectSettings` (calibrated for `international` or `vietnamese_custom`), `StoryBible`, and primary `Screenplay` + `ScreenplayVersion` v1 |
| Create Project (`tv_series` / `web_series`) | Creates `ProjectSettings`, `StoryBible`, and default `Season` 1 |
| Duplicate Project | Clones `Project`, `ProjectSettings`, `StoryBible`, non-deleted `Document`s + latest versions, and `Screenplay`s inside a single DB transaction |
| Add/Rename Character in Scene (Phase 2/3) | Updates `SceneCharacter` join rows and refreshes character appearance list without duplicating character dossiers |
| Reorder Scene (Phase 2) | Updates `Scene.sortOrder` and `ScriptElement.sortOrder` atomically while preserving `StoryBeat.sceneId` and `TimelineEvent.sceneId` references |
| Restore Document/Screenplay Version | Creates a **new** top version with restored content instead of overwriting historical snapshots |
| Delete (Trash) vs Permanent Delete | Default `DELETE` sets `deletedAt`; only explicit `?permanent=true` removes rows and orphaned attachment files on disk |

---

## 5. Complete Sitemap (Phases 1–6)

- `/login`, `/register` — Authentication
- `/dashboard` — Workspace & Dashboard Hub (Phase 1)
- `/projects` — Project Directory with search, filters, archive/delete/duplicate (Phase 1)
- `/projects/new` — Project Creation Wizard/Form (Phase 1)
- `/projects/[id]` — Project Workspace Hub: metadata, format settings, structure overview, documents (Phase 1), expanding with Story Development, Screenplay, & Series tabs (Phases 2–4)
- `/projects/[id]/screenplay/[screenplayId]` — Dedicated Professional Screenplay Editor (Phase 2)
- `/projects/[id]/story/*` — Idea Bank, Logline/Synopsis, Story Bible, Characters & Relationship Map, Plot Structure, Beat Sheet, Dual Timeline, Notes & Research (Phase 3)
- `/projects/[id]/series` — Seasons, Episodes, Season Continuity Overview (Phase 4)
- `/ideas` — Workspace-level Idea Bank (Phase 3)
- `/documents` & `/documents/[id]` — Document Library, Revisioned Editor, Attachments (Phase 1)
- `/search` — Global Full-Text & Filtered Search (Phase 5)
- `/archive` — Archived & Trashed Projects and Documents with Restore / Permanent Delete (Phase 1)
- `/settings` — Profile, Bilingual VI/EN UI, Writing Defaults, Theme, Autosave, Full JSON Backup Export (Phase 1)

---

## 6. Key User Flows

1. **Auth & Workspace Isolation**: Register creates `User` + `Workspace` atomically -> sets `HttpOnly` JWT cookie -> `middleware.ts` enforces access to workspace routes -> every API query filters by `workspaceId`.
2. **Project Lifecycle**: Create minimal or full project -> open `/projects/[id]` -> edit metadata/cover image/format settings -> create project documents -> duplicate or archive -> restore from `/archive` or permanently delete with confirmation.
3. **Non-Destructive Document Writing**: Open `/documents/[id]` -> edit content -> local draft cached immediately -> debounced autosave persists to PostgreSQL/SQLite -> Save Status updates from `Unsaved` -> `Saving...` -> `Saved HH:MM` -> save named revision snapshots -> restore any prior snapshot without losing intermediate history.
4. **Independent Bilingual Switching**: Switch UI between Vietnamese (`vi`) and English (`en`) in top bar or `/settings` -> updates cookie + DB user preference -> creative project/document text remains untouched.

---

## 7. UI/UX Design System

### 7.1 Color Tokens
| Token | Light Theme (Editorial Paper) | Dark Theme (Writing Room) |
|---|---|---|
| `--bg-canvas` | `#F7F6F2` | `#141416` |
| `--bg-surface` | `#FFFFFF` | `#1C1C1F` |
| `--bg-sidebar` | `#F1EFEA` | `#18181B` |
| `--border-subtle` | `#E4E0D8` | `#2B2B30` |
| `--text-primary` | `#18181B` | `#EAE8E3` |
| `--text-secondary` | `#52525B` | `#A1A1AA` |
| `--accent-primary` | `#1E3A5F` | `#7BA3D1` |
| `--status-saved` | `#2E6F40` | `#5FB878` |
| `--status-warning` | `#A16207` | `#EAB308` |
| `--status-danger` | `#991B1B` | `#F87171` |

### 7.2 Typography
- **UI Sans**: `Inter` (with `vietnamese` + `latin` subsets).
- **Screenplay Monospace**: `Courier Prime` (`12pt`, `vietnamese` + `latin` subsets).

### 7.3 Shell Layout
- Collapsible Left Navigation Sidebar + Slim Top Utility Bar + Main Workspace Canvas + Collapsible Right Context Panel.
- Responsive: full 3-pane workspace on Desktop/Laptop, drawer sidebar on Tablet/Mobile.

---

## 8. Implementation Roadmap & QA Gate
- **Phase 1 (Current)**: Core Foundation — Auth, Workspace, Dashboard, Project Management, 25-entity DB Schema, VI/EN Localization, Document Management with Versions & Attachments, Archive/Restore, Settings & JSON Backup.
- **Phase 2**: Professional Screenplay Editor (structured elements, Tab/Enter rules, International & customizable Vietnamese formatting, real pagination, Scene Navigator, Revisions, Script Comparison).
- **Phase 3**: Story Development Suite (Idea Bank, Multi-version Logline/Synopsis, Story Bible, Character Database & Relationship Graph, Story Structures, Drag-and-Drop Beat Sheet, Dual Chronology/Narrative Timeline, Notes & Research).
- **Phase 4**: Series & Episode Management (Seasons, Episodes, Per-Episode Story & Screenplay, Season Continuity Matrix).
- **Phase 5**: Export, Import, Global Search & Backup Restore (`.pdf`, `.fdx`, `.fountain`, `.docx`, `.txt` export + previewed import + full restore).
- **Phase 6**: Optimization, Cross-Browser, Accessibility & Final QA Audit.
