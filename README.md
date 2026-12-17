<p align="center">
  <img src="docs/assets/script-studio-banner.jpg" alt="Script Studio" width="760" />
</p>

# Script Studio

**Ứng dụng desktop viết kịch bản & phát triển câu chuyện — Local-first · Offline-first · Zero-AI · Song ngữ VI/EN**

![Electron](https://img.shields.io/badge/Electron-45-47848F?logo=electron&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-better--sqlite3-003B57?logo=sqlite&logoColor=white)
![Platforms](https://img.shields.io/badge/platform-macOS%20x64%20%7C%20macOS%20arm64%20%7C%20Windows%20x64-lightgrey)
![AI](https://img.shields.io/badge/AI-none-success)

> *English summary:* Script Studio is a cross-platform desktop app for screenwriters and in-house studios. It combines a professional screenplay editor (own pagination engine, Dual Dialogue, revisions) with story development, character & continuity tracking, and offline import/export (PDF, Final Draft, Fountain, DOCX). Everything is stored locally in a portable SQLite "Vault". No cloud, no accounts, no AI, no telemetry.

---

## Mục lục

- [Giới thiệu](#giới-thiệu)
- [Tính năng](#tính-năng)
- [Tải về & cài đặt](#tải-về--cài-đặt)
- [Chạy từ mã nguồn](#chạy-từ-mã-nguồn)
- [Scripts](#scripts)
- [Kiến trúc](#kiến-trúc)
- [Bảo mật](#bảo-mật)
- [Dữ liệu & Vault](#dữ-liệu--vault)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Đóng gói & phát hành](#đóng-gói--phát-hành)
- [Tài liệu](#tài-liệu)
- [Đóng góp](#đóng-góp)
- [Giấy phép](#giấy-phép)

## Giới thiệu

Script Studio dành cho cá nhân, biên kịch và studio nội bộ. Nguyên tắc thiết kế:

| Nguyên tắc | Ý nghĩa |
| :--- | :--- |
| **Local-first / Offline-first** | Dữ liệu nằm trên máy bạn, hoạt động hoàn toàn không cần Internet. |
| **Người dùng sở hữu dữ liệu** | Vault là một thư mục di động (SQLite + tệp đính kèm), dễ sao lưu và di chuyển. |
| **Zero-AI** | Không tích hợp AI. Các kiểm tra (continuity, xung đột lưu) đều tất định, minh bạch. |
| **Phi thương mại** | Không quảng cáo, không subscription, không marketplace, không SaaS. |
| **Song ngữ** | Giao diện tiếng Việt & tiếng Anh. |
| **Chuẩn kịch bản** | Chuẩn quốc tế (Hollywood) và định dạng tùy chỉnh (`NỘI.` / `NGOẠI.`). |

## Tính năng

- **Quản lý dự án & tài liệu** — Phim điện ảnh, phim ngắn, series/web series (`Season → Episode`), TV movie, phim tài liệu; nhân bản, lưu trữ, thùng rác; tài liệu tham khảo & tệp đính kèm; tìm kiếm toàn cục.
- **Phát triển câu chuyện** — Idea Bank (chuyển ý tưởng thành dự án), logline & synopsis nhiều bản, Story Bible, Story Arcs, 9 mẫu cấu trúc, Beat Sheet, Dual Timeline (`Chronology` / `Narrative`), ghi chú nghiên cứu.
- **Trình soạn kịch bản chuyên nghiệp**
  - Các thành phần: Scene Heading, Action, Character, Dialogue, Parenthetical, Transition, Shot, General.
  - **Dual Dialogue** hai cột.
  - **Engine phân trang riêng** (US Letter / A4, Courier 12pt, `(MORE)` / `(CONT'D)`, bảo vệ widow/orphan) — không phụ thuộc print/CSS của trình duyệt.
  - Đánh số cảnh, sắp xếp lại cảnh (giữ nguyên liên kết), revision nhiều màu, so sánh phiên bản theo cảnh/từ, lưu tự động.
- **Nhân vật & Continuity** — Hồ sơ nhân vật, Shared Universe giữa các dự án, sơ đồ quan hệ, tự đồng bộ nhân vật theo cảnh, ma trận Nhân vật × Tập/Cảnh, bộ kiểm tra cảnh báo continuity.
- **Import / Export (offline)** — PDF (Unicode, font đi kèm), Final Draft `.fdx`, Fountain `.fountain`, DOCX, TXT và gói Project Archive `.zip`.
- **Sao lưu & khôi phục** — Sao lưu nóng SQLite thành `.ssbackup.zip` kèm SHA-256, tự động sao lưu định kỳ & xoay vòng, khôi phục có xác minh (tự tạo bản `pre_restore`), xuất bản sao Vault di động, khôi phục bản nháp sau sự cố.

## Tải về & cài đặt

Bản phát hành (khi có) nằm ở trang **Releases** của repository: `.dmg` / `.zip` cho macOS, trình cài đặt `.exe` cho Windows. Kiểm tra toàn vẹn bằng `SHA256SUMS.txt` đi kèm:

```bash
shasum -a 256 -c SHA256SUMS.txt      # macOS
```

> Bản dựng nội bộ hiện **chưa ký số (unsigned)**. Trên macOS, lần đầu hãy mở bằng *chuột phải → Open*, hoặc chạy:
> `xattr -cr "/Applications/Script Studio.app"`

## Chạy từ mã nguồn

**Yêu cầu:** Node.js 22 (xem `.nvmrc`), npm 10+. Trên macOS cần *Xcode Command Line Tools* (`xcode-select --install`) phòng khi phải biên dịch native module — không cần cài Xcode đầy đủ.

```bash
git clone <URL-repository-của-bạn>
cd My-scriptor

npm install        # tự rebuild better-sqlite3 theo ABI của Electron
npm run dev        # Electron + Vite HMR
```

Lần mở đầu tiên, ứng dụng yêu cầu chọn/tạo một **Vault** (mặc định `~/Documents/Script Studio`).

Chi tiết cho macOS Intel: [`docs/DEVELOPMENT_MAC_INTEL.md`](docs/DEVELOPMENT_MAC_INTEL.md).

## Scripts

| Lệnh | Mô tả |
| :--- | :--- |
| `npm run dev` | Chạy chế độ phát triển (Main/Preload watch + Renderer HMR). |
| `npm run dev:debug` | Như trên, kèm inspector (Main `5858`, Renderer `9222`). |
| `npm run typecheck` | Kiểm tra TypeScript (Main/Preload + Renderer). |
| `npm run test:unit` | Unit test (Vitest). |
| `npm run test:integration` | Integration test SQLite/service, chạy bằng Electron Node ABI. |
| `npm run build` | Typecheck + build production vào `out/`. |
| `npm run test:e2e` | E2E trên Electron thật (cửa sổ ẩn, Vault tạm). |
| `npm run test:all` | Chạy tuần tự toàn bộ ở trên. |
| `npm run package:mac:x64` / `package:mac:arm64` / `package:win:x64` | Đóng gói theo nền tảng. |
| `npm run release:mac:x64` | Đóng gói macOS Intel + kiểm định `.app` + tạo checksum. |

> `better-sqlite3` được build cho **Electron ABI**, vì vậy integration test được chạy bằng binary Electron (`ELECTRON_RUN_AS_NODE=1`) chứ không phải Node hệ thống.

## Kiến trúc

Modular monolith, tách rõ các tầng:

```
Renderer (React + Vite + Tailwind)
        │  window.scriptStudio.* (contextBridge)
Preload ── allowlist kênh IPC
        │  Electron IPC + Zod validation
Main Process
  ├─ ipc/handlers     đăng ký kênh, kiểm tra đầu vào
  ├─ services         nghiệp vụ (project, screenplay, character, backup, io…)
  ├─ database         SQLite + Drizzle, migrations, repositories, transactions
  ├─ filesystem       Vault layout, assets, recovery journal
  └─ io               PDF / FDX / Fountain / DOCX / TXT / ZIP
Shared  — contracts (Zod), domain (screenplay engine), i18n, constants
```

Công nghệ chính: **Electron**, **React 19**, **TypeScript**, **Vite (electron-vite)**, **Tailwind CSS 4**, **SQLite (better-sqlite3 + Drizzle ORM)**, **Zod**, **pdf-lib**, **docx**, **mammoth**, **jszip**, **Vitest**, **electron-builder**.

## Bảo mật

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, `webviewTag: false`.
- Renderer không truy cập trực tiếp Node.js, filesystem, SQLite hay API hệ điều hành; mọi thao tác nhạy cảm đi qua preload API có kiểm soát.
- Chỉ các kênh IPC nằm trong allowlist mới được đăng ký; mọi payload được kiểm tra bằng Zod.
- CSP chặt chẽ, chặn điều hướng ngoài ý muốn, từ chối mọi permission request.
- Giao thức `ss-asset://attachment/<id>` kiểm tra host/ID và chống path traversal.
- Khôi phục backup xác minh SHA-256 + `PRAGMA integrity_check` và từ chối zip có đường dẫn nguy hiểm.

## Dữ liệu & Vault

Dữ liệu dự án **không** nằm trong `userData` của Electron mà trong một thư mục Vault do bạn chọn:

```
<Vault>/
├─ vault.json
├─ script-studio.sqlite
├─ assets/        # tệp đính kèm
├─ backups/       # *.ssbackup.zip
├─ recovery/      # bản nháp phục hồi sau sự cố
└─ exports/
```

Chỉ tùy chọn giao diện nhẹ (`app-config.json`) nằm ở `userData`. Sao lưu hoặc di chuyển Vault chỉ cần chép thư mục này (hoặc dùng *Settings → Sao lưu & Khôi phục*).

## Cấu trúc thư mục

```
src/
├─ main/        # Electron Main: services, database, ipc, io, filesystem, window
├─ preload/     # contextBridge API
├─ renderer/    # React UI (pages, components, providers)
└─ shared/      # contracts, domain (screenplay engine), i18n, constants
resources/      # fonts (OFL) & SQL migrations
scripts/        # E2E runner, kiểm định gói, checksum
tests/          # unit & integration
docs/           # tài liệu phát triển & phát hành
_legacy/        # snapshot bản web (Next.js) cũ, không nằm trong bản đóng gói
```

## Đóng gói & phát hành

Đóng gói bằng `electron-builder` ([`electron-builder.yml`](electron-builder.yml)). Mục tiêu: macOS `x64`, macOS `arm64`, Windows `x64`. Do `better-sqlite3` là native module, hãy build từng nền tảng trên đúng hệ điều hành/kiến trúc tương ứng. Workflow CI đa nền tảng: [`.github/workflows/ci-build.yml`](.github/workflows/ci-build.yml).

Chi tiết (ký số, notarization, checksum): [`docs/RELEASE_PIPELINE.md`](docs/RELEASE_PIPELINE.md).

## Tài liệu

- [`docs/DEVELOPMENT_MAC_INTEL.md`](docs/DEVELOPMENT_MAC_INTEL.md) — môi trường & quy trình phát triển trên macOS Intel.
- [`docs/RELEASE_PIPELINE.md`](docs/RELEASE_PIPELINE.md) — đóng gói & phát hành đa nền tảng.

## Đóng góp

Issue và pull request đều được hoan nghênh. Trước khi gửi PR, vui lòng chạy:

```bash
npm run test:all
```

Giữ nguyên các nguyên tắc sản phẩm: local-first, không AI, không telemetry, không phụ thuộc cloud.

## Giấy phép

Chưa chọn giấy phép. Hãy thêm tệp `LICENSE` phù hợp trước khi công khai repository (ví dụ MIT hoặc GPL-3.0); cho đến lúc đó, mặc định mọi quyền được bảo lưu.
