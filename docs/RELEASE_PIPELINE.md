# Quy trình Đóng gói & Phát hành Đa nền tảng

Tài liệu mô tả kiến trúc đóng gói với **`electron-builder`**, chiến lược native module (`better-sqlite3`), và quy trình phát hành cho 3 nền tảng mục tiêu:
- **macOS Intel**: `x64`
- **macOS Apple Silicon**: `arm64`
- **Windows**: `x64`

## 1. Tại sao chọn `electron-builder`

- Đóng gói trọn bộ đầu ra cần thiết cho người dùng cuối với một file cấu hình [`electron-builder.yml`](../electron-builder.yml): `.dmg` + `.zip` cho macOS, trình cài đặt NSIS (`.exe`) + bản `.exe` Portable cho Windows.
- Tự động xử lý `asarUnpack` cho native addon (`better-sqlite3`), kèm `extraResources` cho `resources/fonts` (14 font OFL) và `resources/migrations` (`.sql`).
- Tích hợp sẵn `electron-builder install-app-deps` để khớp ABI native SQLite cho từng nền tảng ngay lúc cài đặt.

## 2. Nguyên tắc Native Module & Cross-Platform Build

**Không build chéo OS/ABI cho `better-sqlite3` nếu thiếu runner bản địa:**
- `better-sqlite3.node` là thư viện C++ biên dịch theo **OS + Architecture + Electron ABI**.
- Không đóng gói bản Windows `.exe` có chứa native addon từ máy Mac Intel để phát hành chính thức; cần build trên từng runner tương ứng (GitHub Actions hoặc máy thật).

Workflow CI tự động tại [`.github/workflows/ci-build.yml`](../.github/workflows/ci-build.yml) thực thi đầy đủ kiểm tra (`typecheck`, `test:unit`, `test:integration`, `build`, `test:e2e`, `electron-builder --dir`) trên:
1. `macos-15-intel` (`x64`)
2. `macos-15` (`arm64`)
3. `windows-latest` (`x64`)

> Universal macOS binary (`universal`) có thể bổ sung ở giai đoạn sau bằng `--universal` sau khi kiểm thử `x64` và `arm64` độc lập.

## 3. Phát hành Nội bộ / Không Ký Chứng Chỉ (Unsigned Internal Release)

Do đây là phần mềm desktop nội bộ / phi thương mại, bạn có thể đóng gói trực tiếp không cần Apple Developer ID hoặc chứng chỉ EV Windows bằng biến `CSC_IDENTITY_AUTO_DISCOVERY=false`:

### Trên macOS Intel (`x64`)
```bash
npm run test:all
npm run release:mac:x64
```
Sản phẩm trong `dist/`:
- `Script Studio-<version>-x64.dmg`
- `Script Studio-<version>-x64.zip`
- `SHA256SUMS.txt`

> Lưu ý cho người dùng macOS khi mở app chưa ký (unsigned): Mở bằng *Chuột phải → Open* ở lần đầu tiên, hoặc chạy `xattr -cr "/Applications/Script Studio.app"`.

### Trên macOS Apple Silicon (`arm64`)
Chạy trên máy Mac Apple Silicon (hoặc runner `macos-15`):
```bash
npm ci
npm run test:all
CSC_IDENTITY_AUTO_DISCOVERY=false npm run package:mac:arm64
npm run checksums
```

### Trên Windows (`x64`)
Chạy trên Windows (hoặc runner `windows-latest`):
```powershell
npm ci
npm run test:all
$env:CSC_IDENTITY_AUTO_DISCOVERY="false"
npm run package:win:x64
npm run checksums
```
Sản phẩm trong `dist/`:
- `Script Studio-Setup-<version>-x64.exe` (NSIS installer cho phép chọn thư mục cài đặt)
- Portable `.exe`

## 4. Ký & Notarization chính thức (Tùy chọn khi có chứng chỉ)

### macOS Developer ID + Notarization
1. Chuẩn bị file entitlements tại [`build/entitlements.mac.plist`](../build/entitlements.mac.plist) (`hardenedRuntime: true`).
2. Thiết lập các biến môi trường trước khi chạy `npm run package:mac:x64` / `package:mac:arm64`:
   - `CSC_LINK` / `CSC_KEY_PASSWORD` (chứng chỉ `.p12` Developer ID Application)
   - `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID` (cho `notarytool`).

### Windows Authenticode
- Thiết lập `WIN_CSC_LINK` và `WIN_CSC_KEY_PASSWORD` trước khi chạy `npm run package:win:x64`.

## 5. Kiểm tra & Xác thực Checksum phát hành

1. Tự động kiểm định bundle `.app` trên Mac Intel bằng:
   ```bash
   npm run verify:package:mac
   ```
   Script sẽ kiểm tra `app.asar`, `better_sqlite3.node` được giải nén, 14 file `.ttf` trong `Resources/fonts/`, `Resources/migrations/0001_initial_schema.sql`, đồng thời chạy cả `--smoke-test` và `--e2e-test` trực tiếp trên binary bên trong `.app`.
2. Tạo file checksum chuẩn cho mọi artifact trong `dist/`:
   ```bash
   npm run checksums
   ```
3. Kiểm tra lại trên máy đích:
   - macOS: `shasum -a 256 -c dist/SHA256SUMS.txt`
   - Windows PowerShell: `Get-FileHash ".\Script Studio-Setup-1.0.0-x64.exe" -Algorithm SHA256`
