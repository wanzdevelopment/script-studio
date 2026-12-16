# Hướng dẫn Phát triển trên macOS Intel (`x86_64`)

Tài liệu này mô tả môi trường, công cụ, lệnh `npm` và quy trình phát triển/đóng gói **Script Studio** trực tiếp trên máy Mac Intel (`x64`).

## 1. Yêu cầu môi trường

- **Hệ điều hành**: macOS (đã kiểm chứng trên macOS Intel `x64`).
- **Node.js**: Phiên bản **22 LTS** (tham chiếu file `.nvmrc`).
  ```bash
  nvm use 22   # hoặc cài Node.js 22.x từ nodejs.org
  node -v
  npm -v
  ```
- **Xcode Command Line Tools (CLT)** — **Không cần cài Xcode đầy đủ (30GB+)**:
  - `better-sqlite3` là native C++ Node addon (`.node`). Dù `electron-builder install-app-deps` ưu tiên tải prebuild, khi không có prebuild khớp ABI của Electron (`Electron 45` dùng Node ABI `24.23.0`), `node-gyp` cần trình biên dịch `clang++` và `make` từ Xcode CLT.
  - Chỉ cần cài gói CLT gọn (~1–2 GB):
    ```bash
    xcode-select --install
    ```
  - Kiểm tra lại:
    ```bash
    xcode-select -p
    clang++ --version
    ```
  - Nếu lỗi header SDK sau khi nâng cấp macOS:
    ```bash
    sudo rm -rf /Library/Developer/CommandLineTools
    xcode-select --install
    ```

## 2. Cài đặt & Native SQLite Rebuild

Khi chạy `npm install` hoặc `npm ci`, script `postinstall` (`electron-builder install-app-deps`) tự động đồng bộ `better-sqlite3.node` theo ABI của Electron 45:

```bash
npm install
```

Nếu bạn nâng cấp phiên bản Electron hoặc Node và gặp lỗi `NODE_MODULE_VERSION mismatch`:

```bash
npm run rebuild:native
```

> Lưu ý: `better-sqlite3.node` được build cho **Electron ABI**, nên script `npm run test:integration` chạy Vitest trực tiếp bằng binary Electron với `ELECTRON_RUN_AS_NODE=1` thay vì Node hệ thống.

## 3. Lệnh phát triển hàng ngày (Terminal)

| Lệnh | Mô tả |
| :--- | :--- |
| `npm run dev` | Khởi chạy `electron-vite` (Main/Preload watcher + Renderer Vite HMR + cửa sổ Electron). |
| `npm run dev:debug` | Khởi chạy kèm Main inspector (`--inspect=5858`) và Chrome DevTools (`--remote-debugging-port=9222`). |
| `npm run typecheck` | Kiểm tra TypeScript cho cả Main/Preload (`tsconfig.node.json`) và Renderer (`tsconfig.web.json`). |
| `npm run test:unit` | Chạy Vitest unit tests (`tests/unit/`). |
| `npm run test:integration` | Chạy SQLite & service integration tests trong Electron Node ABI (`tests/integration/`). |
| `npm run build` | Typecheck và build production bundles vào `out/` (`out/main/index.js`, `out/preload/index.js`, `out/renderer/`). |
| `npm run test:e2e` | Chạy suite E2E tự động (`scripts/run-e2e.mjs`) mở `BrowserWindow` Electron thật trên `out/main/index.js`. |
| `npm run test:all` | Chạy tuần tự toàn bộ: `typecheck` → `test:unit` → `test:integration` → `build` → `test:e2e`. |

## 4. Database Initialization & Đường dẫn lưu trữ

- **Khi phát triển (`npm run dev`)**:
  - Cấu hình app nằm ở `~/Library/Application Support/Script Studio/app-config.json`.
  - Lần đầu mở app, màn hình Vault Setup cho phép chọn hoặc tạo Vault (mặc định tại `~/Documents/Script Studio`).
  - Trong Vault chứa: `vault.json`, `script-studio.sqlite`, `assets/`, `backups/`, `recovery/`, `exports/`.
- **Migration SQL**: Tự động chạy qua `src/main/database/migrator.ts` đọc từ `resources/migrations/` (và tự tạo bản sao lưu nóng `pre-migration-*.sqlite` trước khi áp dụng migration mới).

## 5. Debug Workflow

1. Chạy `npm run dev:debug`.
2. Mở Chrome/Edge truy cập `chrome://inspect` → kết nối port `5858` (Main Process) hoặc `9222` (Renderer Process).
3. Kiểm tra nhanh Health/Security bằng headless smoke test sau `npm run build`:
   ```bash
   env -u ELECTRON_RUN_AS_NODE npx electron out/main/index.js --smoke-test
   ```
   > Lưu ý: Nếu bạn chạy từ terminal bên trong IDE/Electron mà biến môi trường `ELECTRON_RUN_AS_NODE` đang bật, luôn dùng `env -u ELECTRON_RUN_AS_NODE` khi khởi chạy trực tiếp `npx electron ...`.

## 6. Build & Đóng gói trực tiếp trên Mac Intel

```bash
# Đóng gói không ký (internal / local distribution) + kiểm định .app + tạo SHA256SUMS.txt
npm run release:mac:x64
```

Lệnh trên sẽ tạo trong `dist/`:
- `dist/mac/Script Studio.app` (đã qua kiểm định `--smoke-test` và `--e2e-test` trên binary đóng gói)
- `dist/Script Studio-1.0.0-x64.dmg`
- `dist/Script Studio-1.0.0-x64.zip`
- `dist/SHA256SUMS.txt`
