# Phoxsee

**Enterprise Website Compliance Scanner** — Detect cookies, trackers, and privacy regulation violations (GDPR, CCPA, HIPAA) with AI-powered analysis and financial risk estimation.

---

## Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Features](#features)
- [Prerequisites](#prerequisites)
- [Quick Start](#quick-start)
- [Environment Configuration](#environment-configuration)
- [Running the Stack](#running-the-stack)
- [Project Structure](#project-structure)
- [API Reference](#api-reference)
- [Queue Modes](#queue-modes)
- [AI Service](#ai-service)
- [Database](#database)
- [Cookie Intelligence](#cookie-intelligence)
- [Scripts Reference](#scripts-reference)
- [Development](#development)
- [Common Issues](#common-issues)

---

## Overview

Phoxsee is a privacy compliance platform that crawls any website, detects cookies and tracking scripts, identifies the companies behind them, scores compliance risk, and generates downloadable PDF reports with financial penalty estimates under GDPR and CCPA frameworks.

**How it works:**

1. Enter a website URL into the scan input
2. Phoxsee launches a headless Chromium browser via Playwright to crawl the target
3. All cookies and third-party scripts are captured and classified
4. The analyzer engine matches cookies against a database of 300+ known signatures, regex patterns, and fuzzy matching
5. Violations are identified based on GDPR Articles 6, 7, 9, 32, 83, 84 and CCPA Section 1798.150
6. Financial exposure is calculated based on company turnover, violation severity, and jurisdiction
7. A compliance report with risk score, violations, and financial estimates is generated
8. A downloadable PDF report is created for sharing with legal/privacy teams

---

## Architecture

```
+-------------------------------------------------------------------+
|                          PHOXSEE STACK                            |
+-------------------------------------------------------------------+
|                                                                    |
|  +-------------+    +-------------+    +-------------------+      |
|  |   Frontend   |    |   Backend   |    |   AI Service      |      |
|  |  Next.js 14  |--->|  Fastify 5  |--->|  FastAPI/Python   |      |
|  |  Port 3000   |    |  Port 3001  |    |  Port 8000        |      |
|  | Tailwind CSS |    | TypeScript  |    |  ML + LLM         |      |
|  +------+------+    +------+------+    +--------+----------+      |
|         |                  |                      |                |
|         |     +------------+------------+         |                |
|         |     |            |            |         |                |
|         v     v            v            v         v                |
|  +-----------+  +-----------+  +---------------+                  |
|  | PostgreSQL |  |   Redis   |  |  Playwright   |                  |
|  | Port 5432  |  | Port 6379 |  | Chromium Pool |                  |
|  | Cookie DB  |  |  Queues   |  | Headless Brows|                  |
|  +-----------+  +-----------+  +---------------+                  |
|                                                                    |
+-------------------------------------------------------------------+
```

---

## Tech Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| **Frontend** | Next.js + React | 14.2.5 |
| **Styling** | Tailwind CSS | 4.x |
| **UI Components** | Radix UI, Lucide icons | Latest |
| **Backend** | Fastify (Node.js) | 5.6.2 |
| **Language** | TypeScript | 5.9.x |
| **Database** | PostgreSQL | 15+ |
| **Queue/Cache** | Redis + BullMQ | 4.16.x |
| **Browser Automation** | Playwright | 1.58.2 |
| **PDF Generation** | PDFKit | 0.17.2 |
| **AI Engine** | Python FastAPI | Latest |
| **ML** | sentence-transformers, scikit-learn | Latest |
| **Optional LLM** | Ollama (llama3) | Latest |
| **Fuzzy Matching** | Fuse.js + Levenshtein | 6.6.x |

---

## Features

- **Cookie Detection**: Captures all cookies set during page load via Playwright browser context
- **Tracker Identification**: Detects 150+ third-party tracking scripts by URL signature
- **Cookie Intelligence Database**: 300+ verified cookie signatures with company, category, and risk level
- **Multi-Layer Identification**: Exact match, regex pattern, fuzzy matching (Fuse.js + Levenshtein), legacy pattern fallback, AI-based research
- **Unknown Cookie Research**: Automatically queues unidentified cookies for research and AI analysis
- **Compliance Scoring**: Risk score from 0-100 with CRITICAL / HIGH / MEDIUM / LOW levels
- **GDPR Analysis**: Violations mapped to GDPR Articles 6, 7, 9, 83, 84
- **CCPA Analysis**: Penalties estimated under CCPA Section 1798.150
- **Financial Exposure Calculator**: Combined GDPR + CCPA fine estimation based on company revenue and violation severity
- **Industry-Specific Rules**: Healthcare (HIPAA), finance, e-commerce, education compliance rules
- **Business Context Analysis**: Detects industry type from URL and applies relevant risk multipliers
- **PDF Report Generation**: Downloadable compliance reports for legal/privacy teams
- **Queue-Based Processing**: Redis-backed BullMQ queue with inline fallback mode
- **Bull Board Dashboard**: Real-time queue monitoring at `/admin/queues`
- **JWT Authentication**: Simple auth with configurable credentials
- **Rate Limiting**: In-memory rate limiter (45 requests/minute per IP+endpoint)
- **Browser Pool**: Reusable Chromium instances for efficient scanning
- **One-Click Stack**: PowerShell scripts to start/stop/doctor the entire stack

---

## Prerequisites

### Required Services

| Service | Version | Port | Install |
|---------|---------|------|---------|
| **Node.js** | 18+ | -- | [nodejs.org](https://nodejs.org) |
| **PostgreSQL** | 15+ | 5432 | `choco install postgresql` |
| **Redis** | 6+ | 6379 | `choco install redis-64` |
| **Python** | 3.10+ | -- | [python.org](https://python.org) |

### Create Database

```powershell
psql -U postgres -c "CREATE DATABASE phoxsee;"
```

---

## Quick Start

### One-Click Start (Recommended)

From the `SOURCE_CODE` directory:

```powershell
npm run stack:start
```

This starts all three services (backend, frontend, AI) and writes logs to `logs/`.

### Health Check

```powershell
npm run stack:doctor
```

### Stop Everything

```powershell
npm run stack:stop
```

### Manual Start (Development)

**Terminal 1 - Backend:**
```powershell
cd apps/backend
npm install
npm run dev
```

**Terminal 2 - Frontend:**
```powershell
cd apps/web
npm install
npm run dev
```

**Terminal 3 - AI Service:**
```powershell
cd ai
pip install -r requirements.txt
python api_server.py
```

### Open in Browser

| Service | URL |
|---------|-----|
| Frontend | http://localhost:3000 |
| Backend Health | http://localhost:3001/health |
| AI Health | http://localhost:8000/health |
| Queue Dashboard | http://localhost:3001/admin/queues |

---

## Environment Configuration

Copy `.env.example` to `.env` (root) and `apps/backend/.env`:

```powershell
cp .env.example .env
cp .env.example apps/backend/.env
```

### Key Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3001` | Backend API port |
| `DATABASE_URL` | `postgres://postgres:...` | PostgreSQL connection string |
| `REDIS_URL` | `redis://localhost:6379` | Redis connection string |
| `USE_BULL_QUEUE` | `false` | Enable Bull queue mode |
| `SIMPLE_AUTH_ENABLED` | `true` | Enable JWT authentication |
| `SIMPLE_AUTH_EMAIL` | `admin@phoxsee.local` | Default admin email |
| `SIMPLE_AUTH_PASSWORD` | `admin123` | Default admin password |
| `JWT_SECRET` | *(dev default)* | JWT signing secret |
| `NEXT_PUBLIC_API_URL` | `http://localhost:3001` | Frontend-to-backend URL |
| `AI_SERVICE_URL` | `http://localhost:8000` | Backend-to-AI service URL |
| `SKIP_DB` | `false` | Skip database migrations on startup |
| `MAX_CONCURRENT_SCANS` | `3` | Maximum concurrent scan jobs |
| `BROWSER_TIMEOUT` | `60000` | Playwright page load timeout (ms) |

### Queue Tuning

| Variable | Default | Description |
|----------|---------|-------------|
| `QUEUE_INLINE_FALLBACK_MS` | `75000` | Stall timeout before inline fallback |
| `QUEUE_DOCTOR_TIMEOUT_MS` | `5000` | Queue doctor timeout |
| `QUEUE_UNSTICK_TIMEOUT_MS` | `5000` | Queue unstick timeout |
| `QUEUE_STALE_SCAN_MS` | `600000` | Stale scan threshold |
| `QUEUE_STALE_PROCESSING_MS` | `900000` | Stale processing threshold |
| `SCAN_JOB_TIMEOUT_MS` | `300000` | Per-scan job timeout |
| `SCAN_STEP_TIMEOUT_MS` | `180000` | Per-step timeout within a scan |

---

## Authentication

When `SIMPLE_AUTH_ENABLED=true`, the following endpoints require a Bearer token:

- `GET /scans`
- `GET /queue/metrics`
- `GET /api/intelligence/*`
- `POST /api/intelligence/*`

### Login

```powershell
$login = Invoke-RestMethod -Method Post `
  -Uri 'http://localhost:3001/auth/login' `
  -ContentType 'application/json' `
  -Body '{"email":"admin@phoxsee.local","password":"admin123"}'

$headers = @{ Authorization = "Bearer $($login.token)" }
```

### Login Response

```json
{
  "token": "eyJhbG...",
  "tokenType": "Bearer",
  "expiresIn": "24h",
  "user": { "email": "admin@phoxsee.local", "role": "admin" },
  "authEnabled": true
}
```

---

## Running the Stack

### Stack Scripts (PowerShell)

| Command | Description |
|---------|-------------|
| `npm run stack:start` | Start all services (backend, frontend, AI) |
| `npm run stack:stop` | Stop all services |
| `npm run stack:doctor` | Health check all services |

### Logs

When started via `stack:start`, logs are written to:

```
logs/
  backend.out.log
  backend.err.log
  frontend.out.log
  frontend.err.log
  ai.out.log
  ai.err.log
  worker.out.log      # Only when queue mode is enabled
```

### Smoke Test

**Start a scan:**
```powershell
Invoke-RestMethod -Method Post `
  -Uri 'http://localhost:3001/scan' `
  -ContentType 'application/json' `
  -Body '{"url":"https://example.com"}'
```

**Poll status by scan ID:**
```powershell
Invoke-RestMethod -Uri 'http://localhost:3001/scan/<SCAN_ID>'
```

---

## Project Structure

```
SOURCE_CODE/
  .env                          # Root environment config
  .env.example                  # Environment template
  package.json                  # Root scripts (stack:start/stop/doctor)
  README.md                     # This file

  apps/
    backend/                    # Fastify API server
      src/
        index.ts                # Main server entry (routes, auth, CORS, rate limiting)
        db/
          index.ts              # PostgreSQL connection pool
          database.ts           # Database utilities
        data/
          scan_repo.ts          # Scan CRUD operations
          tracker_db.ts         # Known tracker signatures (150+)
        services/
          crawler_service.ts    # Playwright browser automation
          analyzer_service.ts   # Core compliance analysis engine
          browser.pool.ts       # Reusable Chromium instance pool
          pdf_service.ts        # PDFKit report generation
          ai_client.ts          # HTTP client for AI service
          research_web_client.ts # Web research for unknown cookies
        intelligence/
          cookie_database_COMPLETE.ts  # 300+ cookie signatures
          real_cookie_database.ts       # Real cookie data
          real_pattern_matcher.ts       # Regex pattern matching
          real_financial_calculator.ts  # GDPR/CCPA fine estimation
          business_context.ts           # Industry analysis
          research_engine.ts            # Unknown cookie research
        queue/
          scan.queue.ts         # BullMQ scan queue config
          research.queue.ts     # Research queue
          redis.config.ts       # Redis connection config
        workers/
          scan.worker.ts        # Bull queue scan worker
          research.worker.ts    # Research worker
        utils/
          logger.ts             # Pino logger
      migrations/
        002_cookie_database.sql # Cookie signatures schema
        003_cookie_research.sql # Research queue schema
      scripts/
        dbMigrate.ts            # Run migrations
        cookieStats.ts          # Cookie database statistics
        verifyTopCookies.ts     # Auto-verify top 500 cookies
        verifyCookies.ts        # Verify cookie signatures
        harvestCookies.ts       # Harvest cookies from live sites
        importHarvestedCookies.ts
        processResearchQueue.ts # Process research queue
        generatePatterns.ts     # Generate regex patterns
        queueDoctor.ts          # Queue diagnostics
        queueUnstick.ts         # Unstick stalled jobs
      tests/
        load.test.js
      reports/                  # Generated PDF reports
      package.json
      tsconfig.json

    web/                        # Next.js 14 frontend
      src/
        app/
          page.tsx              # Landing page with scan input
          layout.tsx            # Root layout
          globals.css           # Global styles + Tailwind
          dashboard/page.tsx    # Scan history dashboard
          report/page.tsx       # Compliance report viewer
          docs/page.tsx         # API documentation
          pricing/page.tsx      # Pricing tiers
          login/page.tsx        # Authentication page
          admin/page.tsx        # Admin panel
          settings/page.tsx     # User settings
        components/
          AppHeader.tsx
          ui/                   # Custom shadcn-style components
            button.tsx
            card.tsx
            badge.tsx
            input.tsx
            alert.tsx
        lib/
          utils.ts              # cn() utility
      next.config.mjs
      tsconfig.json
      postcss.config.mjs
      package.json

  ai/                           # Python AI service
    api_server.py               # FastAPI entry point (port 8000)
    real_ai_engine.py           # ML cookie classification engine
    specialized_phoxsee_model.py # Domain-specific model
    auto_trainer.py             # Auto-retraining logic
    Modelfile                   # Ollama model configuration
    requirements.txt            # Python dependencies

  scripts/
    start_stack.ps1             # One-click stack startup
    stop_stack.ps1              # One-click stack shutdown
    doctor_stack.ps1            # Health check all services
    ui_smoke_test.js            # UI smoke test

  logs/                         # Service logs (created at runtime)
```

---

## API Reference

### Health and Status

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/` | No | API status banner |
| `GET` | `/health` | No | Full health check (DB, Redis, AI) |

### Authentication

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `POST` | `/auth/login` | No | Login and receive JWT token |
| `GET` | `/auth/me` | Yes | Get current user info |

### Scanning

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `POST` | `/scan` | No | Start a new compliance scan |
| `GET` | `/scan/:id` | No | Get scan status and results |
| `GET` | `/scan/status/:jobId` | No | Get job status by queue job ID |
| `GET` | `/scans` | Yes | List recent scans |
| `GET` | `/report` | No | Legacy report endpoint (`?id=...`) |
| `GET` | `/scan/report/:id/pdf` | No | Download PDF report |

**Start Scan:**
```json
POST /scan
{
  "url": "https://example.com"
}
```

**Start Scan Response:**
```json
{
  "jobId": "inline-abc-123",
  "scanId": "abc-123-...",
  "status": "queued",
  "message": "Scan accepted (inline background mode)"
}
```

**Scan Result (when completed):**
```json
{
  "id": "abc-123-...",
  "target_url": "https://example.com",
  "status": "completed",
  "findings": {
    "report": {
      "riskScore": 45,
      "riskLevel": "HIGH",
      "violations": [...],
      "financialRiskEstimate": "GDPR: EUR 10M-EUR 20M | CCPA: $2,500-$7,500",
      "cookieIntelligence": { ... },
      "exposureBreakdown": { ... }
    }
  }
}
```

### Queue Management

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/queue/metrics` | Yes | Queue statistics |
| `GET` | `/admin/queues/*` | -- | Bull Board UI |

### Intelligence API

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/api/intelligence` | Yes | Intelligence status |
| `GET` | `/api/intelligence/industry-rules` | Yes | Industry compliance rules |
| `POST` | `/api/intelligence/risk-score` | Yes | Calculate risk score |
| `GET` | `/api/intelligence/business-opportunities` | Yes | Business opportunities |

### AI Service API

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `http://localhost:8000/health` | AI service health |
| `POST` | `http://localhost:8000/analyze` | Analyze cookies with ML |

**Analyze Request:**
```json
POST /analyze
{
  "url": "https://example.com",
  "cookies": ["_ga", "_fbp", "session_id"]
}
```

---

## Queue Modes

Phoxsee supports two scan execution modes:

### Inline Mode (Default)

```
USE_BULL_QUEUE=false
```

- Scans run as inline background tasks within the Fastify process
- No worker process needed
- Simpler setup, suitable for development and small deployments
- Automatic garbage collection when memory exceeds 800MB

### Bull Queue Mode

```
USE_BULL_QUEUE=true
INLINE_SCAN_WORKER=true   # Run worker in-process (default)
```

- Scans are enqueued into Redis-backed BullMQ
- Worker processes jobs asynchronously
- Supports job retries, rate limiting, and priority
- Monitor via Bull Board at `http://localhost:3001/admin/queues`
- Set `INLINE_SCAN_WORKER=false` and run `npm run worker` in a separate terminal for true decoupled processing

### Inline Fallback

```
QUEUE_INLINE_FALLBACK_MS=75000
```

When queue mode is enabled and a job stalls (no progress for 75 seconds), the backend automatically falls back to inline processing to prevent scans from being stuck.

### Queue Diagnostics

```powershell
cd apps/backend
npm run queue:doctor    # Diagnose stuck/failed jobs
npm run queue:unstick   # Unstick stalled jobs
```

---

## AI Service

The AI service provides ML-based cookie classification as a supplementary intelligence layer.

### Runtime Modes

| Mode | Description | Dependencies |
|------|-------------|-------------|
| `ml` | RandomForest classifier + sentence-transformers embeddings | Full Python ML stack |
| `ml+llm` | ML + Ollama local LLM explanations | ML stack + Ollama server |
| `fallback` | Heuristic prefix-based classification | No ML dependencies |

### How It Works

1. Cookie names are embedded using `all-MiniLM-L6-v2` sentence-transformer
2. A RandomForest classifier predicts the owning company
3. Optional Ollama integration generates natural language explanations
4. Fallback mode uses prefix matching (e.g., `_ga` -> Google, `_fbp` -> Meta)

### Setup

```powershell
cd ai
pip install -r requirements.txt
python api_server.py
```

The AI service runs on port 8000. The backend communicates with it via `AI_SERVICE_URL`.

### Auto-Training

```powershell
cd ai
python auto_trainer.py
```

---

## Database

### Schema (Auto-Migrated on Startup)

The backend runs migrations automatically on startup unless `SKIP_DB=true`.

**Core Tables:**

| Table | Description |
|-------|-------------|
| `scans` | Scan jobs and results |
| `cookie_signatures` | Verified cookie database (300+) |
| `cookie_sightings` | Observed cookie appearances |
| `cookie_companies` | Company information |
| `cookie_patterns` | Regex patterns for cookie identification |
| `cookie_research` | Research results for unknown cookies |
| `cookie_research_queue` | Queue of cookies pending research |

### Seed Data

Cookie signatures are seeded automatically. Top cookie data is available in:
- `apps/backend/scripts/top10000.json`
- `apps/backend/scripts/top100_seed.json`
- `apps/backend/scripts/harvested_cookies.json`

### Manual Migration

```powershell
cd apps/backend
npm run db:migrate
```

---

## Cookie Intelligence

### Identification Pipeline

When a cookie is detected during a scan, Phoxsee identifies it through a multi-layer pipeline:

1. **Exact Match** -- Direct lookup in the in-memory cookie signature cache (100% confidence)
2. **Pattern Match** -- PostgreSQL regex pattern matching against `cookie_patterns` table (70-90% confidence)
3. **Fuzzy Match** -- Fuse.js fuzzy search + Levenshtein distance against verified signatures (variable confidence)
4. **Legacy Pattern Match** -- Fallback regex matching against bundled `REAL_COOKIE_DATABASE` patterns
5. **Unknown** -- Cookie is queued for AI-based research and web research

### Cookie Signature Fields

| Field | Description |
|-------|-------------|
| `name` | Cookie name |
| `company` | Owning company |
| `category` | Advertising, Analytics, Necessary, Functional, etc. |
| `risk_level` | low, medium, high, critical |
| `gdpr_articles` | Relevant GDPR articles |
| `ccpa_relevant` | Whether CCPA applies |
| `verification_status` | verified, pending, rejected |
| `pattern` | Regex pattern for name matching |

### Financial Calculations

**GDPR (Article 83-84):**
- Base fine calculated from violation count and severity
- Industry multiplier (1.5x for Healthcare, Finance)
- Revenue-based scaling (up to 4% annual global turnover)

**CCPA (Section 1798.150):**
- Per-violation statutory damages ($100-$750 per consumer)
- California user count scaling
- Total exposure based on affected population

---

## Scripts Reference

### Backend Scripts (`apps/backend/`)

| Command | Description |
|---------|-------------|
| `npm run db:migrate` | Run SQL migrations |
| `npm run stats:cookies` | Show cookie database statistics |
| `npm run verify:500` | Auto-verify top cookie signatures |
| `npm run db:verify` | Verify cookie signatures |
| `npm run harvest:cookies` | Scrape cookies from live sites |
| `npm run ingest:harvest` | Import harvested cookie data |
| `npm run research:pending` | Process research queue |
| `npm run generate:patterns` | Generate regex patterns |
| `npm run queue:doctor` | Diagnose queue issues |
| `npm run queue:unstick` | Unstick stalled jobs |

### Root Scripts

| Command | Description |
|---------|-------------|
| `npm run stack:start` | Start all services |
| `npm run stack:stop` | Stop all services |
| `npm run stack:doctor` | Health check all services |

---

## Development

### Backend Development

```powershell
cd apps/backend
npm install
npm run dev          # ts-node-dev with hot reload
```

### Frontend Development

```powershell
cd apps/web
npm install
npm run dev          # Next.js dev server with hot reload
```

### AI Service Development

```powershell
cd ai
pip install -r requirements.txt
python api_server.py
```

### Load Testing

```powershell
cd apps/backend
npx artillery run tests/load.test.js
```

---

## Common Issues

| Issue | Solution |
|-------|----------|
| `EADDRINUSE` on port 3000 or 3001 | Run `npm run stack:stop` then `npm run stack:start` |
| Frontend timeout in doctor | Wait a few seconds and rerun `npm run stack:doctor` (first Next.js build can be slow) |
| Redis/Postgres connection errors | Ensure PostgreSQL and Redis services are running locally |
| Scans stuck in QUEUED state | Run `npm run queue:unstick` in `apps/backend` |
| PDF generation failed | Non-fatal -- check scan results via `/scan/:id` instead |
| AI service unavailable | Backend operates without AI -- cookie identification uses the database-based pipeline |
| `SKIP_DB=true` mode | Use for smoke tests without a running database -- some features will be unavailable |
| PostgreSQL download blocked (403) | Download manually from https://www.postgresql.org/download/windows/ and install |
| Python venv missing pip | Run `python -m ensurepip --upgrade` inside the venv |

---

## License

Proprietary -- All rights reserved.
