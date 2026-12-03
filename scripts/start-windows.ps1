# Build and start Prelegal and its database, then wait until both are healthy.
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
if (-not (Test-Path (Join-Path $repoRoot '.env'))) {
    Write-Error "Missing $repoRoot\.env. Copy .env.example to .env and fill it in."
    exit 1
}
docker compose --project-directory $repoRoot up --build --detach --wait
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host 'Prelegal is running at http://localhost:8001'
