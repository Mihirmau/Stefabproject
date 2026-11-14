# Stefab Smart Planning — Deployment Guide (Windows / Docker Desktop)

This document describes how to deploy and operate the Stefab Smart Demand & Production Planning System using the provided Docker Compose package on **Docker Desktop for Windows (WSL2 backend)**.

> **Data safety:** Never point this stack at the live Neon/production database for testing. All verification in this project stage was performed on isolated disposable databases. Live Neon remains on its existing migration head until a separate, human-approved upgrade is executed with a backup.

## 1. Prerequisites

- Windows 10/11 with **Docker Desktop** installed and running (WSL2 engine recommended).
- At least 8 GB RAM available to Docker (Prophet/ML workloads benefit from more).
- Ports available (defaults): `8080` (frontend), `8000` (backend API), `5432` (Postgres), `6379` (Redis). Adjust `*_PORT` values in `.env` if a port is already taken (for example a local dev API on 8000).
- Default host bindings: `8080` on all interfaces (LAN users reach the app here), while the backend API, Postgres and Redis bind to `127.0.0.1` only. Override with `FRONTEND_BIND`, `BACKEND_BIND`, `DB_BIND`, `REDIS_BIND` if you deliberately need remote access.
- Git/PowerShell for running scripts.

## 2. Package contents (key files)

- `stefab-planning/docker-compose.yml` — services: `db` (Postgres 16), `redis`, `backend` (FastAPI), `frontend` (Nginx + built React SPA).
- `stefab-planning/Dockerfile`, `stefab-planning/nginx.conf` — frontend image (`/api` proxied to backend).
- `stefab-backend/Dockerfile` — backend image.
- `stefab-planning/.env.docker.example` — environment template.
- `stefab-backend/scripts/` — operational scripts (`.ps1` + `.bat` wrappers): `start`, `stop`, `update`, `rollback`, `backup`, `restore`, `seed`, `create_user`, `import_users`, `reset_password`, `deactivate_user`, `migrate_from_neon`, and verification helpers.
- `.gitattributes` (both repos) — line-ending rules (LF for container/shell-critical files).

## 3. First-time setup

1. **Configure environment**
   - In `stefab-planning/`, copy `.env.docker.example` to `.env`.
   - Set strong values: `POSTGRES_PASSWORD`, `SECRET_KEY` (>=32 chars), and review `CORS_ORIGINS` / `ALLOWED_HOSTS` for the URL users will access.
   - Set `HOST_BACKUP_PATH` to a **Windows folder** Docker Desktop can mount (e.g. `C:/stefab-backups`). This path is mounted into the DB container as `/backups`.

2. **Start the stack**
   ```powershell
   cd stefab-planning
   docker compose up -d --build
   ```
   Or use `stefab-backend\scripts\start.ps1` (defaults to the planning compose directory).
   Wait for all four services to report `healthy` (`docker compose ps`). The backend only starts after Postgres and Redis are healthy, and the frontend only after the backend healthcheck passes.

3. **Apply migrations (Alembic, required)**
   ```powershell
   docker compose run --rm backend alembic -c alembic.ini upgrade head
   docker compose run --rm backend alembic -c alembic.ini current   # expect 009_forecast_jobs (head)
   ```
   Migrations must be applied before serving traffic (the API starts fine but tables do not exist until this step). Verify on an empty DB and on a copy of existing data before upgrading any real dataset.

4. **Seed (optional, first-time/dev)**
   ```powershell
   docker compose run --rm -e SEED_ADMIN_PASSWORD="<strong-password>" `
     -e SEED_PRODUCTION_MANAGER_PASSWORD="<strong-password>" `
     backend python scripts/seed.py
   ```
   `scripts/seed.py` **requires** both passwords and exits with an error if they are empty, so pass them as shown (container env, not host env). Optionally set `SEED_ADMIN_BRANCH` (default `DEL`). Do not commit secrets; prefer shell history-safe input where possible.

5. **Verify**
   - Frontend: `http://localhost:8080` (default) — the SPA login page loads
   - API health through the proxy: `http://localhost:8080/api/health` → `{"status":"healthy","database_connected":true,"redis_connected":true,...}`
   - Direct API health (loopback only): `http://127.0.0.1:8000/health`
   - Log in with a seeded account and confirm Dashboard/System Status load; deep links such as `/system-status` work (nginx SPA fallback).

## 4. Docker Compose behavior

- **Named DB volume:** `stefab_db_data` persists PostgreSQL data across container restarts/recreates. **`docker compose down -v` removes volumes and deletes data** — do not use `-v` unless you intend to destroy the database.
- **Restart policy:** all services use `restart: unless-stopped` (auto-restart on failure/reboot unless explicitly stopped).
- **Healthchecks:** `db`/`redis` use `pg_isready`/`redis-cli ping`; `backend` calls `GET /health` (API + database); `frontend` fetches `/` with `wget` against `127.0.0.1` (nginx listens on IPv4 only, so `localhost` can resolve to `::1` and fail). `docker compose ps` should show `healthy` for all four.
- **Proxy and client IPs:** nginx proxies `/api/*` to `backend:8000` and strips the `/api` prefix; the backend runs with `--proxy-headers --forwarded-allow-ips` so audit logs and rate limiting see the real client IP instead of the nginx container IP.
- **Backup path mount:** `${HOST_BACKUP_PATH:-./backups}` on the host is mounted to `/backups` in the `db` container. Use this for `pg_dump` outputs accessible from Windows.
- **Redis:** included for forecast caching; `/health` reports `redis_connected: true`. The app still falls back to in-memory cache if Redis is unavailable, and forecast execution remains in-process by design.
- **Frontend build arg:** `VITE_API_URL` (default `/api`) is baked into the bundle at build time; change it only if the API is served from a different origin/path.

## 5. Backups and restore (evidence-driven)

- **Backup (inside compose network / from host tools):**
  ```powershell
  docker compose exec db pg_dump -U <POSTGRES_USER> -d <POSTGRES_DB> -Fc -f /backups/stefab_backup.dump
  ```
  The dump will appear in `HOST_BACKUP_PATH` on Windows. Existing wrappers: `stefab-backend/scripts/backup.ps1` and `backup.bat` (require `pg_dump` in PATH or `DATABASE_URL`/`MIGRATION_DATABASE_URL`).

- **Restore:**
  ```powershell
  docker compose exec db pg_restore -U <POSTGRES_USER> -d <POSTGRES_DB> --clean --if-exists /backups/stefab_backup.dump
  ```
  Or use `restore.ps1`/`restore.bat`. Always restore into an isolated/target database and verify application health and row counts before treating as authoritative.

- **Round-trip expectation:** take backup, restore to a separate disposable DB, run `alembic current`/health checks and spot-check key counts before cutover. Record actual outputs in `STATUS.md` or your run log.

## 6. Updates and rollback

- **Update (rebuild + migrate):** `stefab-backend\scripts\update.ps1` runs `docker compose up -d --build` and `alembic upgrade head`.
- **Rollback:** `stefab-backend\scripts\rollback.ps1 -Revision -1` runs `alembic downgrade` (review reversibility and take a backup first). Redeploy the matching application version if schema/code must stay compatible.
- **Stop/start:** `stop.ps1` / `start.ps1`. `stop.ps1 -RemoveVolumes` destroys DB data (guarded by explicit flag).

## 7. Windows operations notes

- **Firewall:** allow inbound TCP to the published frontend port (default 8080) only from trusted networks/users if others must access the machine. Postgres (5432), Redis (6379) and the backend API (8000) are bound to `127.0.0.1` by default and are therefore not reachable from the LAN; do not widen `DB_BIND`/`REDIS_BIND`/`BACKEND_BIND` unless you also firewall and secure them.
- **Docker Desktop on sign-in:** enable “Start Docker Desktop when you sign in” in Docker Desktop settings if the app must be available after user logon.
- **Keep machine awake:** for a workstation-hosted deployment, configure Windows Power & sleep settings to prevent sleep during operating hours (or use an always-on host/VM). `restart: unless-stopped` restarts containers after Docker/host restart, but a sleeping machine will not serve users.
- **WSL2 resources:** if builds/ML runs are slow or killed, increase Docker Desktop WSL2 memory/CPU limits.

## 8. Migrations and live Neon

- Schema changes go through Alembic only. Verify every migration on an **empty database** and on a **copy of existing data** before applying to live.
- **Live Neon is currently at `003_role_based_operations`** (per project status); upgrades `004–009` are pending and must be executed only as a separate, human-approved maintenance step with a verified backup/restore plan.

## 9. Security checklist

- Set unique, strong `SECRET_KEY` and DB passwords; never commit `.env` or real credentials.
- Run with `APP_ENV=production`, `DEBUG=false`, secure CORS/allowed hosts, and HTTPS termination in front if exposed beyond localhost/trusted LAN (configure reverse proxy/TLS as appropriate; `COOKIE_SECURE=true` when HTTPS).
- Restrict DB/Redis network exposure. Use non-superuser runtime DB roles where possible.

## 10. Troubleshooting

- `docker compose logs -f backend db` for errors; `docker compose ps` shows per-service health (all four should read `healthy`).
- Health: `GET /health` (DB/Redis connectivity). Auth/rate limits and login lockout are enforced server-side.
- If Prophet/model runs are slow on first use, allow time for model fitting; forecast dispatch is backgrounded and status is visible via System Status / `/forecast/status`.
- **Forecasts come back labelled `Statistical Baseline` instead of `Prophet`:** Prophet could not initialize. `app/ml/prophet_model.py` catches that and falls back deliberately. Inside the image, `prophet==1.1.5` requires `numpy<2` (NumPy 2 removed `np.float_`) and `cmdstanpy==1.2.0` (later versions reject Prophet's trimmed bundled CmdStan as "missing makefile"); both are pinned in `../stefab-backend/requirements.txt`. The backend image build fails fast with `prophet stan backend OK` only when this is correct, so a green build means the Prophet path works. Verify at runtime with:
  ```powershell
  docker compose exec backend python -c "from app.ml.prophet_model import train_and_forecast_prophet; p=[{'ds':f'2025-{m:02d}-01','y':100+m*3} for m in range(1,13)]; print(train_and_forecast_prophet(p,3)[3])"
  ```
  Expected: `Prophet`.
- **Port already in use on the host:** change `FRONTEND_PORT`/`BACKEND_PORT`/`DB_PORT`/`REDIS_PORT` in `.env`; the compose file interpolates them. A local dev API on `8000` is why `BACKEND_PORT=8001` is used in some setups.
- **Backend reachable but `/api` calls fail through the browser:** confirm `VITE_API_URL=/api` was set when the frontend image was built (it is baked in at build time), then rebuild: `docker compose up -d --build frontend`.

## Guarded live database upgrade

`stefab-backend/scripts/upgrade_live_neon.ps1` (wrapper: `upgrade_live_neon.bat`)
runs the upgrade in the only order that is safe for a live database:

1. **Inspect** — reads the current Alembic revision and per-table row counts.
   Tables introduced later report `-1`, so a `003` database works fine.
2. **Back up** — `pg_dump -Fc` into `backups/stefab_live_<stamp>.dump`, checks the
   size, and writes a `.sha256` next to it.
3. **Rehearse** — starts a throwaway `postgres:16-alpine` container on a free
   host port, restores the backup into it, runs `alembic upgrade head`, and
   asserts the revision reached head with every pre-existing row count unchanged.
   Any failure aborts before the live database is touched.
4. **Confirm** — requires the exact text `UPGRADE LIVE <database-name>`
   (interactive prompt, or `-ConfirmToken` for scripted runs).
5. **Upgrade live** — `alembic upgrade head` against the live URL, then verifies
   the revision and re-checks row counts.

The URL is never printed (the password is masked). Prefer the environment
variable so it stays out of shell history:

```powershell
$env:STEFAB_LIVE_DATABASE_URL = "postgresql://owner:***@host/db?sslmode=require"
cd stefab-backend
.\scripts\upgrade_live_neon.ps1 -RehearsalOnly      # backup + rehearsal, live untouched
.\scripts\upgrade_live_neon.ps1                     # prompts for UPGRADE LIVE <db>
```

Host `psql`/`pg_dump` are optional: when they are missing the script uses the
`postgres:16-alpine` image through Docker (loopback URLs are routed via
`host.docker.internal`).

### Rollback behaviour

`alembic downgrade` now works down to `003_role_based_operations`. Company-wide
audit rows (ADMIN login, branch administration) have no branch and cannot exist
in the pre-`006` schema, so `006`'s downgrade parks them in
`audit_logs_company_wide_archive` (nothing is deleted) and `006`'s upgrade moves
them back and drops the archive. Rolling below `004` drops the archive together
with branch scoping, because those rows are meaningless without branches.

A restore from the pre-upgrade dump remains the supported rollback for live; the
downgrade path exists so a rollback is possible without one.

### Running the app against an external database (Neon)

`docker-compose.yml` defaults the backend to the bundled `db` service. To run the
same stack against an external PostgreSQL (Neon), add to `stefab-planning/.env`:

```
APP_DATABASE_URL=postgresql://user:password@host/dbname?sslmode=require
```

then `docker compose up -d backend`. The value is used for both `DATABASE_URL`
and `MIGRATION_DATABASE_URL`; leave it unset to keep the local database.

Note: Neon runs PostgreSQL 18, so `upgrade_live_neon.ps1` uses `postgres:18-alpine`
as its client/rehearsal image. A client older than the server major version
refuses to dump (`aborting because of server version mismatch`).
