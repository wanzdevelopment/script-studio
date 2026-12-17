<p align="center">
  <img src="docs/assets/script-studio-banner.jpg" alt="Script Studio logo" width="720" />
</p>

<p align="center">
  <strong>A local-first desktop workspace for screenwriting and story development.</strong>
</p>

<p align="center">
  <img alt="Development stage: under active development" src="https://img.shields.io/badge/stage-under%20active%20development-orange" />
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue" />
  <img alt="Verified on macOS Intel (x64)" src="https://img.shields.io/badge/verified-macOS%20Intel%20(x64)-lightgrey" />
  <img alt="Built with Electron" src="https://img.shields.io/badge/built%20with-Electron-47848F" />
</p>

Script Studio is an Electron desktop application that brings story development, screenplay writing, character tracking, and project organization into one offline workspace. All data is stored on your own machine in a portable folder called a *Vault*. There is no account, no cloud service, and no commercial/SaaS component.

> **AI disclosure:** Script Studio is developed with the assistance of AI tools. The application itself does not contain AI features. See [AI-Assisted Development Disclosure](#ai-assisted-development-disclosure).

## Table of Contents

- [Project Status](#project-status)
- [About Script Studio](#about-script-studio)
- [Features](#features)
- [Technology Stack](#technology-stack)
- [Screenshots](#screenshots)
- [Installation](#installation)
- [Development Setup](#development-setup)
- [Project Architecture](#project-architecture)
- [Roadmap](#roadmap)
- [AI-Assisted Development Disclosure](#ai-assisted-development-disclosure)
- [Contributing](#contributing)
- [License](#license)
- [Disclaimer](#disclaimer)

## Project Status

**Development Stage: Under Active Development — Exact Release Stage Not Yet Established.**

The repository does not yet define a release stage (alpha, beta, etc.), and no public release has been published. The `1.0.0` version in `package.json` is inherited from an earlier web prototype of this project and should not be read as a stable-release claim.

What the repository currently shows:

- The Electron application builds, launches, and is packaged for macOS Intel (x64) on the maintainer's machine.
- The main product areas listed under [Implemented](#implemented) exist in code and are covered by automated tests.
- The application has **not** been through formal user testing, and it has not been manually validated on Windows or on Apple Silicon.
- No release builds are published, and the macOS build is unsigned and not notarized.

**Is it ready for general use?** No. It is suitable for evaluation, development, and testing. Do not rely on it as the only copy of important work; keep independent backups. Functionality, data schema, and architecture may change during development.

Automated results from the most recent local run on macOS Intel (x64), Node.js 22, Electron 45:

| Check | Result |
| :--- | :--- |
| `npm run typecheck` | passed |
| `npm run test:unit` | 6 files, 25 tests passed |
| `npm run test:integration` | 7 files, 23 tests passed |
| `npm run test:e2e` (real Electron window) | passed |
| Packaged `.app` smoke and E2E checks | passed |

These results are local. The GitHub Actions workflow in [`.github/workflows/ci-build.yml`](.github/workflows/ci-build.yml) is defined for macOS x64, macOS arm64, and Windows x64, but it has not yet run on GitHub because the repository has not been published.

## About Script Studio

Script Studio is for screenwriters, authors, and small creative teams who want a dedicated tool for developing a story and writing a screenplay without depending on an online service.

It aims to address a few practical problems:

- Story material, characters, and scripts often live in separate tools. Script Studio keeps them in one project.
- Screenplay formatting is easy to get wrong. The editor uses its own pagination engine rather than relying on browser print behavior.
- Vietnamese-language scripts have conventions (for example `NỘI.` / `NGOẠI.` scene headings) that many tools do not support. Script Studio supports both international and a customizable Vietnamese format.
- Writers should own their data. Everything is kept in a plain folder (SQLite database plus attachments) that can be copied, backed up, or moved.

Product principles:

- **Local-first and offline-first** — no network connection is required to use the application.
- **User-owned data** — projects are stored in a user-chosen Vault, not in hidden application storage.
- **Not commercial** — no advertising, subscriptions, marketplace, or SaaS component.
- **Bilingual interface** — Vietnamese and English.
- **Extensible** — the codebase is organized as a modular monolith so features can be added over time.

## Features

Classification is based on the code, the database schema, and the automated tests in this repository. "Implemented" means the feature exists and has been exercised by automated tests; it does not mean it has been validated by real-world use.

### Implemented

**Workspace and projects**
- Vault creation and switching, with SQLite integrity checks (foreign keys and attachment verification).
- Projects of several types (feature film, short film, TV series, web series, TV movie, documentary, general writing), including duplication, archive, and trash/restore.
- Documents and file attachments, and global full-text search across project content.
- A one-way importer for the SQLite database of the earlier web prototype (`prisma/dev.db`).

**Story development**
- Idea Bank, with conversion of an idea into a project.
- Logline and multi-slot synopsis, Story Bible, story elements, story arcs, story structure templates, Beat Sheet, and notes.
- Dual timeline (chronological and narrative).
- Series management: seasons and episodes, with episode reordering.

**Screenplay editor**
- Element types: scene heading, action, character, dialogue, parenthetical, transition, shot, general.
- Dual Dialogue (two-column).
- A custom pagination engine (US Letter and A4, Courier-style 12 pt layout, `(MORE)` / `(CONT'D)` handling, widow/orphan control) that does not depend on browser print/CSS.
- Scene management and reordering, scene numbering, autosave, and a crash-recovery journal.
- Versions and revision tracking (including revision colors), with scene- and word-level comparison.
- International and customizable Vietnamese format settings.

**Characters and continuity**
- Character profiles, characters shared across projects, and a relationship graph.
- Automatic linking of characters to scenes when a script is saved.
- Continuity entries, a character-by-episode/scene matrix, and rule-based (non-AI) continuity warnings.

**Import and export** (offline)
- Export: PDF (Unicode, bundled fonts), Final Draft `.fdx`, Fountain, DOCX, plain text, and a full project archive `.zip`.
- Import: Fountain, Final Draft `.fdx`, DOCX, and PDF text extraction, with a preview step before committing.

**Backup and recovery**
- Hot backups of the database plus attachments into `.ssbackup.zip` archives with SHA-256 checksums.
- Manual and scheduled automatic backups, with automatic rotation of old automatic backups.
- Verified restore (checksum and SQLite integrity check, plus an automatic safety backup before restoring), and export of a portable copy of the Vault.

**Application and platform**
- Vietnamese and English interface, light and dark themes, native application menu.
- Electron hardening: context isolation, sandbox, no Node integration in the renderer, a strict Content Security Policy, and a validated IPC allowlist.
- Packaging for macOS Intel (x64) with `electron-builder`, and an automated check of the packaged app.

### In Progress

Nothing in the repository is currently marked as partially built. The following items are **implemented in configuration but not yet verified**:

- Windows x64 packaging (`npm run package:win:x64`) — configured, never run.
- macOS Apple Silicon packaging (`npm run package:mac:arm64`) — configured, never run.
- The multi-platform GitHub Actions workflow — written, never executed.
- Compatibility of exported `.fdx` / Fountain / PDF files with third-party tools has been tested only through the project's own tests, not against Final Draft or other screenwriting software.

### Planned

- Manual validation on Windows and Apple Silicon.
- Code signing and notarization (macOS) and code signing (Windows).
- Published release builds with checksums.
- Real application screenshots and end-user documentation.
- Removal of the legacy web-prototype material (see [Project Architecture](#project-architecture)).

### Not Implemented

- Cloud sync, accounts, or real-time collaboration. (The data model uses stable IDs and a local-first layout, but no sync mechanism exists.)
- Automatic application updates.
- A Linux build target (not configured).
- Any AI functionality inside the application.

## Technology Stack

Taken from `package.json` and the project configuration.

| Area | Technology |
| :--- | :--- |
| Desktop shell | Electron 45 |
| Build tooling | electron-vite 6, Vite 8 |
| UI | React 19, React Router 7, Tailwind CSS 4, `lucide-react`, `class-variance-authority`, `clsx`, `tailwind-merge` |
| Language | TypeScript 5 |
| Database | SQLite via `better-sqlite3`, with Drizzle ORM; SQL migrations in `resources/migrations` |
| Validation | Zod (IPC payloads and shared contracts) |
| Import/export | `pdf-lib` + `@pdf-lib/fontkit`, `docx`, `mammoth`, `unpdf`, `fast-xml-parser`, `jszip` |
| Packaging | electron-builder |
| Testing | Vitest (unit and integration); a custom Electron E2E runner (`scripts/run-e2e.mjs`) |
| Runtime | Node.js 22 (see [`.nvmrc`](.nvmrc)) |

Bundled fonts (Courier Prime, IBM Plex Mono, Inter, Noto Serif) are stored in `resources/fonts` and are used so that PDF output and the editor work offline with Vietnamese diacritics.

Not used: shadcn/ui (the UI components are project-specific), Electron Forge, or any AI/LLM SDK.

## Screenshots

Screenshots of the application are **pending**. No application screenshots have been added to the repository yet.

## Installation

No prebuilt releases are published yet, so the application currently has to be run or built from source.

### Prerequisites

- **Node.js 22** and npm (the version is pinned in `.nvmrc`; the project was developed with Node.js v22.24.0 and npm 10.9.9).
- **Git**.
- **macOS:** Xcode Command Line Tools (`xcode-select --install`). They are needed only if `better-sqlite3` has to be compiled from source; the full Xcode app is not required.
- **Windows:** Windows is a configured target but has not been verified. A C++ build toolchain may be needed if no prebuilt `better-sqlite3` binary matches.

### Clone and install

```bash
git clone <repository-url>
cd <repository-folder>
npm install
```

The repository URL is not yet defined. `npm install` runs a `postinstall` step (`electron-builder install-app-deps`) that prepares `better-sqlite3` for Electron's ABI. If you change the Electron or Node version and hit a native-module error, run `npm run rebuild:native`.

### Run in development mode

```bash
npm run dev
```

On first launch you will be asked to choose or create a Vault folder (the default suggestion is `Script Studio` inside your Documents folder).

### Production build

```bash
npm run build          # typecheck + production bundles in out/
```

### Package the application

| Command | Output | Status |
| :--- | :--- | :--- |
| `npm run package:dir` | Unpacked app in `dist/` for the current platform | Verified on macOS x64 |
| `npm run package:mac:x64` | `.dmg` and `.zip` for macOS Intel | Verified |
| `npm run package:mac:arm64` | macOS Apple Silicon build | Not verified |
| `npm run package:win:x64` | Windows installer and portable `.exe` | Not verified |
| `npm run release:mac:x64` | macOS x64 package, packaged-app verification, and `SHA256SUMS.txt` | Verified |

Because `better-sqlite3` is a native module, build each platform on that platform. Builds are unsigned unless you provide signing credentials. On macOS, an unsigned build may need to be opened with right-click → Open, or by clearing the quarantine attribute (`xattr -cr "/Applications/Script Studio.app"`).

More detail: [`docs/DEVELOPMENT_MAC_INTEL.md`](docs/DEVELOPMENT_MAC_INTEL.md) and [`docs/RELEASE_PIPELINE.md`](docs/RELEASE_PIPELINE.md). These two documents are currently written in Vietnamese.

## Development Setup

### Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Electron with Vite hot reload. |
| `npm run dev:debug` | Same, with a Main-process inspector on port 5858 and a Renderer remote-debugging port on 9222. |
| `npm run typecheck` | Type-check the Main/Preload and Renderer projects. |
| `npm run test:unit` | Run unit tests (Vitest). |
| `npm run test:integration` | Run SQLite/service integration tests inside Electron's Node runtime. |
| `npm run test:e2e` | Launch the built app (`out/`) and run end-to-end checks. Requires `npm run build` first. |
| `npm run test:all` | Typecheck, unit, integration, build, and E2E in sequence. |
| `npm run preview` | Preview the production build with electron-vite. |
| `npm run checksums` | Write `dist/SHA256SUMS.txt` for release artifacts. |
| `npm run verify:package:mac` | Check the packaged macOS `.app` and run smoke and E2E tests against it. |

Notes:

- `better-sqlite3` is built for Electron's ABI, so integration tests run through the Electron binary (`ELECTRON_RUN_AS_NODE=1`) instead of the system Node.js.
- Some scripts use POSIX-style inline environment variables (`test:integration`, `release:mac:x64`). They have only been run on macOS and may need adjustment on Windows.
- If you launch `npx electron` manually from a shell where `ELECTRON_RUN_AS_NODE` is set, unset it first (for example `env -u ELECTRON_RUN_AS_NODE npx electron out/main/index.js --smoke-test`).

### Directory structure

```text
src/
  main/          Electron main process: services, database, IPC handlers, import/export, filesystem, windows
  preload/       Context-bridge API exposed to the renderer
  renderer/      React user interface (pages, components, providers, router)
  shared/        Zod contracts, screenplay domain engine, i18n dictionaries, constants
resources/
  fonts/         Bundled fonts
  migrations/    SQL schema migrations
scripts/         E2E runner, packaged-app verification, checksum generation
tests/
  unit/          Vitest unit tests
  integration/   SQLite and service integration tests
docs/            Development and release notes, plus assets
build/           Application icons and macOS entitlements
_legacy/         Snapshot of the earlier web prototype (see below)
```

### Data locations

- **Vault** (chosen by the user): `vault.json`, `script-studio.sqlite`, `assets/`, `backups/`, `recovery/`, `exports/`.
- **Electron `userData`**: only a small `app-config.json` (language, theme, active Vault path, backup preferences, window bounds).

## Project Architecture

Script Studio is a modular monolith split into layers:

```text
Renderer (React)  ──window.scriptStudio──▶  Preload (contextBridge, channel allowlist)
                                                │ Electron IPC, payloads validated with Zod
                                                ▼
                                       Main process
                         IPC handlers → services → repositories/Drizzle → SQLite (WAL, foreign keys)
                                              └→ filesystem (Vault layout, assets, recovery journal)
                                              └→ import/export engines (PDF, FDX, Fountain, DOCX, TXT, ZIP)
Shared: contracts, screenplay pagination/parser/diff engine, i18n
```

- The renderer has no direct access to Node.js, the filesystem, SQLite, or OS APIs. Everything goes through the preload API.
- The window is created with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, and `webSecurity: true`, and a Content Security Policy is applied. Only registered IPC channels are accepted.
- The database schema (31 tables) is created by SQL migrations that are checksum-verified, and a database snapshot is taken before applying new migrations to an existing Vault.
- Attachments are served to the UI through a custom `ss-asset://attachment/<id>` protocol that validates the host and ID.

**Repository note:** the project was migrated from an earlier Next.js web prototype to Electron. The previous source is preserved in `_legacy/`, and `prisma/`, `storage/`, `docs/ARCHITECTURE.md`, and `docs/PRODUCTION.md` also belong to that prototype. They describe the old web application, not the current desktop app, and are not part of the packaged build.

## Roadmap

No dates are promised.

### Completed

- [x] Electron foundation with a hardened security configuration
- [x] Application shell, navigation, Vietnamese/English interface, themes
- [x] SQLite Vault, schema, migrations, attachments, legacy database importer
- [x] Project and document management, archive, global search
- [x] Story development suite and series management
- [x] Screenplay editor with a custom pagination engine, Dual Dialogue, and revisions
- [x] Character database, relationships, and continuity management
- [x] Offline import/export (PDF, FDX, Fountain, DOCX, TXT, project ZIP)
- [x] Backup, verified restore, and crash recovery
- [x] Automated unit, integration, and Electron E2E tests; macOS x64 packaging

### In Progress

- [ ] Verification of Windows x64 and macOS arm64 builds
- [ ] First execution of the multi-platform CI workflow

### Planned

- [ ] Application screenshots and user-facing documentation
- [ ] English translation of the development and release documents
- [ ] Code signing and notarization
- [ ] Published, checksummed release builds
- [ ] Clean-up of legacy prototype files
- [ ] Formal contribution guidelines

### Future Considerations

- [ ] Optional sync (the architecture is meant to allow it; nothing is implemented)
- [ ] Universal macOS build
- [ ] Automatic updates
- [ ] Additional import/export formats

## AI-Assisted Development Disclosure

Script Studio is developed with the assistance of AI tools. AI was used as part of the software development process, for example for design discussion, code generation, refactoring, test writing, and documentation. This README was also written with AI assistance and checked against the repository contents.

This does not mean the project was built autonomously by AI. A human maintainer directs the work, reviews it, and is responsible for the project. The proportion of AI-generated code has not been measured and no claim is made about it.

Please keep two things separate:

1. **AI-assisted development** — how the software is written. This applies to Script Studio.
2. **AI features inside the application** — functionality that users interact with. Script Studio currently has none: the dependency list contains no AI/LLM libraries, and the application does not require network access. Checks such as continuity warnings are rule-based.

The tools used are not named here.

## Contributing

There is no formal contribution process or `CONTRIBUTING.md` yet. Until one exists, this is the intended workflow:

1. Open an issue describing the bug or proposal before starting larger changes.
2. Fork the repository and create a branch for your change.
3. Run `npm run test:all` and make sure it passes.
4. Keep changes focused, and update documentation when behavior changes.
5. Submit a pull request describing what changed and how you tested it.

Contributions must stay consistent with the product principles above: local-first, offline-capable, and no telemetry or cloud dependency. If you use AI tools to prepare a contribution, please say so in the pull request.

## License

Script Studio is intended to be released under the **MIT License**.

```text
Copyright (c) <year> <copyright holder>
```

The copyright holder and year have not been set. **A `LICENSE` file does not yet exist in this repository** and must be added before publishing; until then this README is the only statement of license intent.

## Disclaimer

Script Studio is under active development. It may contain incomplete functionality, bugs, and breaking changes, including changes to the data format. It is provided without warranty and is not presented as production-grade software. Back up your Vault independently, and test import/export results before using them in production work.
