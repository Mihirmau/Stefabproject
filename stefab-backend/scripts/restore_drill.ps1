param(
  [string]$BackupDir = "$env:USERPROFILE\stefab-backups",
  [string]$DumpFile
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$compose = Join-Path $root '..\stefab-planning\docker-compose.yml'

if (-not $DumpFile) {
  $DumpFile = (Get-ChildItem $BackupDir -Filter 'stefab_local_*.dump' | Sort-Object LastWriteTime -Descending | Select-Object -First 1).FullName
}
if (-not $DumpFile -or -not (Test-Path $DumpFile)) { throw "No backup dump found in $BackupDir" }
$container = (docker compose -f $compose ps -q db).Trim()
if (-not $container) { throw "Database container is not running." }

$scratch = 'stefab_restore_drill'
$sql = @"
SELECT count(*) FROM pg_database WHERE datname='$scratch'
"@
$exists = (docker exec $container psql -U stefab_app -d postgres -tAc $sql).Trim()
docker exec $container psql -U stefab_app -d postgres -c "DROP DATABASE IF EXISTS $scratch;" | Out-Null
docker exec $container psql -U stefab_app -d postgres -c "CREATE DATABASE $scratch;" | Out-Null

Write-Host "Restoring $DumpFile into scratch database $scratch ..."
$dumpPath = (Resolve-Path $DumpFile).Path
docker cp $dumpPath "${container}:/tmp/drill.dump" | Out-Null
docker exec $container pg_restore -d $scratch -U stefab_app --no-owner --no-privileges /tmp/drill.dump 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) { Write-Warning "pg_restore reported issues (see above); comparing counts anyway." }

$query = "select 'orders='||(select count(*) from orders)||', users='||(select count(*) from users)||', forecast_results='||(select count(*) from forecast_results)||', inventory_levels='||(select count(*) from inventory_levels)||', branches='||(select count(*) from branches);"
$live = (docker exec $container psql -U stefab_app -d stefab -tAc $query).Trim()
$drill = (docker exec $container psql -U stefab_app -d $scratch -tAc $query).Trim()
Write-Host "live  : $live"
Write-Host "drill : $drill"
if ($live -eq $drill) { Write-Host "RESTORE_DRILL=PASS (counts identical)" } else { Write-Warning "RESTORE_DRILL=FAIL (counts differ)" }

docker exec $container psql -U stefab_app -d postgres -c "DROP DATABASE $scratch;" | Out-Null
Write-Host "Scratch database dropped."
