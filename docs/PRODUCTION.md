# Production Deployment Guide — Script Studio v1.0.0

## 1. Environment Configuration (`.env`)

Required variables:
- `DATABASE_URL`:
  - Single-node SQLite (zero external DB): `file:./dev.db` (or `file:/app/data/script-studio.db` in Docker).
  - Multi-user / cloud PostgreSQL: `postgresql://USER:PASSWORD@HOST:5432/DB_NAME?schema=public`.
- `SESSION_SECRET`: Cryptographically random hex string (**at least 32 characters**, 64+ recommended). Generate via:
  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```
- `STORAGE_DIR`: Directory where uploaded images and attachments are stored privately (default `./storage/uploads`).
- `COOKIE_SECURE`:
  - Leave unset for automatic detection (`https://` / `X-Forwarded-Proto: https` enables `Secure` cookies; `http://localhost` works without HTTPS).
  - Set `"true"` when running exclusively behind an HTTPS reverse proxy.
  - Set `"false"` only if accessing over plain HTTP on a trusted private LAN.

---

## 2. Single-Machine Production Launch (Node.js)

```powershell
# 1. Install dependencies & sync Prisma schema
npm ci
npx prisma generate
npx prisma db push

# 2. Verify TypeScript & build optimized production bundle
npm run typecheck
npm run prod:build

# 3. Verify preflight & launch production server
npm run prod:start
```

On Windows, you can also run:
```powershell
powershell -ExecutionPolicy Bypass -File scripts/start-production.ps1 -Port 3000
```

Verify health endpoint:
```bash
curl -s http://127.0.0.1:3000/api/health
```
Expected HTTP `200`:
```json
{
  "status": "ok",
  "product": "Script Studio",
  "version": "1.0.0",
  "database": "connected",
  "storage": "ready"
}
```

---

## 3. Docker Production Deployment

1. Set a strong `SESSION_SECRET` in your environment or `.env`:
   ```bash
   export SESSION_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
   ```
2. Build and start the container:
   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   ```
3. Data persistence volumes:
   - `script_studio_data` → `/app/data` (SQLite database)
   - `script_studio_storage` → `/app/storage` (Uploaded attachments & covers)

---

## 4. HTTPS Reverse Proxy (Recommended for Internet / Remote Access)

When placing Script Studio behind Nginx or Caddy with TLS:
- Forward `Host`, `X-Forwarded-For`, and `X-Forwarded-Proto: https` headers to `127.0.0.1:3000`.
- Set `COOKIE_SECURE="true"` in `.env`.
- Increase max upload body size to `15m` in your proxy (uploads allow up to `10 MB` per attachment).

---

## 5. Switching from SQLite to PostgreSQL

1. Update `provider = "postgresql"` in `prisma/schema.prisma`.
2. Start PostgreSQL (e.g., `docker compose up -d postgres`) and set PostgreSQL `DATABASE_URL` in `.env`.
3. Regenerate client & push schema:
   ```bash
   npx prisma generate
   npx prisma db push
   npm run prod:build
   ```

---

## 6. Backups & Recovery

1. **In-App Backup**: In **Settings → Backup & Restore**, download the complete JSON workspace backup (`GET /api/settings/export-account`) or export individual projects as `.zip` archives.
2. **Infrastructure Backup**: Regularly back up:
   - The database (`prisma/dev.db` or PostgreSQL dump)
   - The attachment storage directory (`STORAGE_DIR` / `./storage/uploads`)
