# Runbook - Phoxsee Local Stack

This project now has one-click local stack scripts.

## Prerequisites

Install the following locally:

### PostgreSQL (version 15+)
```powershell
# Using Chocolatey
choco install postgresql

# Or download from https://www.postgresql.org/download/windows/
```

### Redis
```powershell
# Using Chocolatey
choco install redis-64

# Or download from https://github.com/tporadowski/redis/releases
```

After installation, ensure both services are started:
- PostgreSQL should run on port 5432
- Redis should run on port 6379

Create the database:
```powershell
psql -U postgres -c "CREATE DATABASE phoxsee;"
```

## Quick start
From `SOURCE_CODE`:

```powershell
npm run stack:start
npm run stack:doctor
```

Open:
- Frontend: `http://localhost:3000`
- Backend health: `http://localhost:3001/health`
- AI health: `http://localhost:8000/health`

Stop everything:

```powershell
npm run stack:stop
```

## Queue mode vs inline mode
Backend supports two scan execution modes.

- `USE_BULL_QUEUE=false` (default): stable inline background processing (no worker process needed)
- `USE_BULL_QUEUE=true`: Bull queue mode (requires worker)
- `QUEUE_INLINE_FALLBACK_MS=75000` (default): when queue mode is enabled and a job stalls with no progress, backend auto-falls back to inline processing.
- `QUEUE_DOCTOR_TIMEOUT_MS=5000` and `QUEUE_UNSTICK_TIMEOUT_MS=5000`: keep queue diagnostics bounded so local checks do not hang when Redis is unavailable.

Set this in:
- `SOURCE_CODE/apps/backend/.env`
- `SOURCE_CODE/.env`

## Logs
When started via `stack:start`, logs are written to:
- `SOURCE_CODE/logs/backend.out.log`
- `SOURCE_CODE/logs/backend.err.log`
- `SOURCE_CODE/logs/frontend.out.log`
- `SOURCE_CODE/logs/frontend.err.log`
- `SOURCE_CODE/logs/ai.out.log`
- `SOURCE_CODE/logs/ai.err.log`
- `SOURCE_CODE/logs/worker.out.log` (only when queue mode is enabled)

## Smoke test
```powershell
# Start scan
Invoke-RestMethod -Method Post -Uri 'http://localhost:3001/scan' -ContentType 'application/json' -Body '{"url":"https://example.com"}'

# Poll status by scan ID
Invoke-RestMethod -Method Get -Uri 'http://localhost:3001/scan/<SCAN_ID>'
```

## Simple auth
Simple auth is enabled for dashboard/admin APIs.

- Login endpoint: `POST http://localhost:3001/auth/login`
- Protected endpoints: `/scans`, `/queue/metrics`, `/api/intelligence/*`
- Default local credentials:
  - Email: `admin@phoxsee.local`
  - Password: `admin123`

Example:
```powershell
$login = Invoke-RestMethod -Method Post -Uri 'http://localhost:3001/auth/login' -ContentType 'application/json' -Body '{"email":"admin@phoxsee.local","password":"admin123"}'
$headers = @{ Authorization = "Bearer $($login.token)" }
Invoke-RestMethod -Method Get -Uri 'http://localhost:3001/scans' -Headers $headers
```

## Verify 500 cookies
Run the deterministic auto-verifier for top cookie signatures:

```powershell
cd SOURCE_CODE/apps/backend
npm run verify:500
npm run stats:cookies
```

## Common issues
- `EADDRINUSE` on port `3001` or 3000: run `npm run stack:stop` then `npm run stack:start`.
- Frontend timeout in doctor: rerun `npm run stack:doctor` after a few seconds (first Next.js boot can be slower).
- Redis/Postgres errors: ensure PostgreSQL and Redis services are running locally.
