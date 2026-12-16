# Script Studio — v1.0.0

Nền tảng viết kịch bản phim và phát triển câu chuyện chuyên nghiệp trên web (**Human-first · Zero-AI · Writing-first · Bilingual VI/EN**).

## Tính năng cốt lõi

- **Workspace & Projects**: Phim điện ảnh, Phim ngắn, Series truyền hình / Web Series (`Season → Episode`), TV Movie, Tài liệu; lưu trữ & thùng rác khôi phục an toàn.
- **Professional Screenplay Editor**: Định dạng chuẩn Quốc tế/Hollywood & chuẩn Tiếng Việt tùy chỉnh (`NỘI./NGOẠI.`, `Courier New` / `IBM Plex Mono` đầy đủ dấu tiếng Việt), phân trang theo khổ giấy US Letter / A4, quản lý cảnh, so sánh & khôi phục phiên bản, lưu nháp offline IndexedDB + phát hiện xung đột đồng bộ.
- **Story Development Suite**: Idea Bank, Logline & Synopsis đa phiên bản, Story Bible, Character Database & sơ đồ quan hệ trực quan, Story Structure, Beat Sheet kéo thả, Dual Timeline (`Chronology` vs `Narrative`), Notes & Research.
- **Import / Export & Backup**: Xuất PDF, Final Draft (`.fdx`), Fountain (`.fountain`), DOCX, TXT, Project Archive (`.zip`), và sao lưu/khôi phục toàn bộ workspace dạng JSON không ghi đè.
- **Zero AI & Data Ownership**: Không tích hợp AI ở bất kỳ chức năng nào. Mọi dữ liệu sáng tác lưu trữ cục bộ hoặc trên hạ tầng riêng của bạn.

## Khởi chạy Production (Local / Windows / Linux)

1. Chuẩn bị file `.env` (tham khảo `.env.example` và đặt `SESSION_SECRET` ngẫu nhiên tối thiểu 32 ký tự):
   ```powershell
   Copy-Item .env.example .env
   ```
2. Đồng bộ database & build bản chính thức:
   ```powershell
   npx prisma generate
   npx prisma db push
   npm run prod:build
   ```
3. Kiểm tra preflight & khởi chạy production server:
   - **Windows PowerShell**:
     ```powershell
     powershell -ExecutionPolicy Bypass -File scripts/start-production.ps1 -Port 3000
     ```
   - **NPM script**:
     ```bash
     npm run prod:start
     ```
4. Truy cập ứng dụng tại `http://localhost:3000` (health check: `GET /api/health`).

Xem hướng dẫn triển khai đầy đủ (Docker, Reverse Proxy HTTPS, chuyển sang PostgreSQL, sao lưu dữ liệu) tại [`docs/PRODUCTION.md`](docs/PRODUCTION.md).
