param(
  [string]$BackupDir = "$env:USERPROFILE\stefab-backups",
  [int]$RetentionDays = 30
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
if (!(Test-Path $BackupDir)) { New-Item -ItemType Directory -Path $BackupDir | Out-Null }

$stamp = Get-Date -Format 'yyyyMMdd_HHmmss'
$file = Join-Path $BackupDir "stefab_local_$stamp.dump"
$container = (docker compose -f (Join-Path $root '..\stefab-planning\docker-compose.yml') ps -q db).Trim()
if (-not $container) { throw "Database container is not running. Start the stack first (start-demo.ps1)." }

# Dump inside the container and copy the file out: PowerShell redirection of a
# native command's stdout is text-encoded and would corrupt the binary archive.
docker exec $container pg_dump -U stefab_app -Fc -f /tmp/stefab_backup.dump stefab
if ($LASTEXITCODE -ne 0) { throw "pg_dump failed" }
docker cp "${container}:/tmp/stefab_backup.dump" $file | Out-Null
docker exec $container rm -f /tmp/stefab_backup.dump | Out-Null
if (-not (Test-Path $file)) { throw "Backup copy failed" }

$sha = (Get-FileHash -Path $file -Algorithm SHA256).Hash
"$sha  $(Split-Path -Leaf $file)" | Set-Content "$file.sha256"
$size = (Get-Item $file).Length
Write-Host "Backup: $file ($size bytes) sha256=$sha"

$cutoff = (Get-Date).AddDays(-$RetentionDays)
Get-ChildItem $BackupDir -Filter 'stefab_local_*.dump' |
  Where-Object { $_.LastWriteTime -lt $cutoff } |
  ForEach-Object {
    Remove-Item $_.FullName -Force
    Remove-Item "$($_.FullName).sha256" -Force -ErrorAction SilentlyContinue
    Write-Host "Pruned: $($_.Name)"
  }
Write-Host "Retention: $RetentionDays days, folder: $BackupDir"
