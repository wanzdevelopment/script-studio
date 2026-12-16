# Script Studio — v1.0.0

Ứng dụng desktop chuyên nghiệp dành cho biên kịch, nhà phát triển câu chuyện và studio nội bộ (**Electron · Local-first · Offline-first · Zero-AI · Bilingual VI/EN · Cross-platform**).

## Nguyên tắc thiết kế

- **Zero-AI & Human-first**: Không tích hợp AI ở bất kỳ tính năng nào. Mọi công cụ kiểm tra logic (tính nhất quán Continuity, phát hiện xung đột lưu) hoàn toàn tất định và minh bạch.
- **Local-first & Offline-first**: Toàn bộ dữ liệu nằm trên máy người dùng trong **Vault** di động (`script-studio.sqlite`, `vault.json`, `assets/`, `backups/`, `recovery/`, `exports/`). Chỉ cấu hình giao diện nhẹ (`app-config.json`) được lưu tại Electron `userData`.
- **Không thương mại hóa**: Không quảng cáo, không subscription, không marketplace, không bắt buộc tài khoản hay cloud.
- **Bảo mật Electron nghiêm ngặt**: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, CSP chặt chẽ, preload `contextBridge` whitelist với `ALLOWED_IPC_CHANNELS` kiểm định bằng Zod.

## Tính năng chính

- **Vault & Portable Storage**: Khởi tạo / chuyển đổi nhiều Vault độc lập, kiểm tra toàn vẹn SQLite + Foreign Keys + Assets, và nhập dữ liệu từ tệp `prisma/dev.db` của bản cũ (chế độ đọc-only an toàn).
- **Projects, Documents & Global Search**: Quản lý dự án (`feature_film`, `short_film`, `tv_series`, `web_series`, `tv_movie`, `documentary`, `general_writing`), nhân bản sâu, lưu trữ/thùng rác, tài liệu tham khảo và tệp đính kèm qua giao thức `ss-asset://attachment/<id>`.
- **Story Development & Series Hub**: Idea Bank (kèm chuyển đổi atomic sang Project), Logline & 5 slot Synopsis, Story Bible, Story Arcs, 9 mẫu Story Structure, Beat Sheet, Dual Timeline (`Chronology` vs `Narrative`), Notes và quản lý `Season → Episode`.
- **Professional Screenplay Engine**: Hỗ trợ chuẩn Quốc tế/Hollywood & chuẩn Tiếng Việt tùy chỉnh (`NỘI./NGOẠI.`, bộ font OFL bundled offline gồm Courier Prime & IBM Plex Mono đầy đủ dấu tiếng Việt), Dual Dialogue 2 cột (`^`), pagination engine chuyên dụng (US Letter / A4, `(MORE)` / `(CONT'D)`), scene reordering giữ nguyên ID liên kết, quản lý Revision đa màu và so sánh Diff theo cảnh/từ.
- **Characters & Continuity**: Hồ sơ nhân vật 5 tab, Shared Universe cross-project, sơ đồ quan hệ tương tác, tự động đồng bộ `scene_characters` khi lưu kịch bản, Continuity Tracker (ma trận Nhân vật × Tập/Cảnh) và bộ kiểm tra cảnh báo tất định.
- **Offline Import / Export**: Xuất & nhập Final Draft (`.fdx`), Fountain (`.fountain`), xuất PDF Unicode offline (`@pdf-lib/fontkit`), DOCX, TXT và gói Project Archive `.zip`.
- **Hot Backup, SHA-256 Restore & Crash Recovery**: Sao lưu nóng SQLite (`VACUUM INTO`) kèm mã kiểm tra SHA-256 vào `.ssbackup.zip`, tự động sao lưu định kỳ & xoay vòng bản auto, tự tạo snapshot `pre_restore` trước khi khôi phục, xuất bản sao Vault di động và quản lý Crash Recovery drafts.

## Khởi chạy nhanh (macOS Intel / macOS Apple Silicon / Windows)

```bash
# 1. Cài đặt dependencies & rebuild native SQLite (better-sqlite3) cho Electron ABI
npm install

# 2. Chạy môi trường phát triển (Electron + Vite HMR)
npm run dev

# 3. Kiểm tra toàn bộ (Typecheck, Unit, Integration, Production Build, E2E trên Electron thật)
npm run test:all
```

Xem chi tiết hướng dẫn phát triển và build trên Mac Intel tại [`docs/DEVELOPMENT_MAC_INTEL.md`](docs/DEVELOPMENT_MAC_INTEL.md) và quy trình phát hành đa nền tảng tại [`docs/RELEASE_PIPELINE.md`](docs/RELEASE_PIPELINE.md).
