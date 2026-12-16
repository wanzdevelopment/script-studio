param(
  [int]$Port = 3000
)

$ErrorActionPreference = "Stop"

Write-Host "Running Script Studio production preflight..." -ForegroundColor Cyan
node scripts/preflight-prod.mjs --require-build
if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}

$env:NODE_ENV = "production"
Write-Host "Starting Script Studio v1.0.0 on http://localhost:$Port ..." -ForegroundColor Green
npx next start -p $Port
