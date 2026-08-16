# Phoxsee Repository Forensic Audit

**Audit date:** 2026-08-16  
**Audit scope:** Entire repository, excluding generated/vendor/cache/log/PDF output  
**Method:** Static source inspection, import and execution tracing, schema comparison, security review, dataset measurement, TypeScript/Python checks, URL-validator probes, and bounded runtime smoke testing  
**Overall verdict:** **MAJOR REFACTOR**  
**Current maturity:** **Prototype**

## 1. Executive verdict

Phoxsee is a prototype, not a production SaaS and nowhere near enterprise-ready.

The code contains a real Playwright crawler, cookie collection, limited tracker detection, cookie-name matching, PostgreSQL persistence, Bull queues, PDF generation, and a functional scan/results UI. Those pieces are genuine.

However:

- The primary scan, scan history, individual reports, PDFs, queue metrics, and Bull Board are effectively public.
- The scanner is vulnerable to SSRF through DNS resolution and redirects.
- Browser pooling is race-prone and launches Chrome with `--no-sandbox`.
- Queue fallback can execute the same scan twice.
- User ownership is mostly absent from persistence and authorization.
- Tracker intelligence contains only **6 tracker signatures**, not 150+.
- The bundled fallback cookie intelligence contains **36 entries**, not 300+.
- A separate 95-entry database is imported but never seeded or used directly.
- AI does not participate in the result being shown to users.
- The RandomForest has no checked-in model or training dataset.
- “Auto-training” does not train a model.
- Pricing, admin settings, profile settings, and much of the product surface are static or simulated.
- There is effectively no automated test suite.
- Numerous large “enterprise intelligence” modules are dead code.

**Deployment verdict: do not expose this application to the public internet.**

## 2. What Phoxsee actually does

The genuine happy path is:

1. Accept a URL without authentication.
2. Perform superficial synchronous validation.
3. Store a scan in PostgreSQL or a process-local in-memory map.
4. Execute inline or enqueue a Bull job.
5. Launch a Playwright Chromium context.
6. Visit one or more same-origin pages.
7. Collect browser-context cookies after each page.
8. Collect network requests whose Playwright resource type is `script`.
9. Match six hardcoded tracker families by substring.
10. Identify cookie names from PostgreSQL, regex rows, fuzzy matching, or a 36-entry fallback list.
11. Generate up to three coarse findings.
12. Calculate a risk score using fixed increments of 50/30/30.
13. Attach non-numeric statutory/regulatory context.
14. Save a large JSON result in `scans.findings`.
15. Generate a PDF.
16. Poll and display the result.

It does **not** inspect consent state, pre-consent versus post-consent behavior, privacy policies, request payloads, data destinations beyond script URLs, local/session storage, pixels, XHR/fetch trackers, form collection, CMP behavior, geolocation behavior, authenticated flows, HIPAA applicability, CCPA thresholds, controller/processor relationships, lawful basis, or actual legal violations.

## 3. Repository statistics

Excluding vendor/build/cache/log/PDF output:

| Area | Files | Approximate physical LOC |
|---|---:|---:|
| Backend TypeScript | 43 | 7,901 |
| Frontend TypeScript/TSX | 26 | 3,710 |
| Backend/scripts | 15 | 2,006 |
| AI/Python | 4 | 241 |
| SQL migrations | 2 | 74 |
| Tests | 1 | 60 |
| **Total code/test/script files** | **91** | **13,992** |

Including manifests, configuration, datasets, and documentation, there are approximately **105 meaningful repository files**.

The LOC is inflated by:

- a roughly 995-line backend entrypoint;
- several 200–500-line dead “intelligence” modules;
- 569-line user settings and 432-line admin settings screens;
- harvesting/research scripts;
- duplicated cookie databases;
- AI-agent-generated commentary and speculative abstractions.

Largest files include:

- `apps/backend/src/index.ts` — roughly 995 LOC.
- `apps/web/src/app/user/settings/page.tsx` — 569 LOC.
- `apps/web/src/app/dashboard/page.tsx` — 532 LOC.
- `apps/backend/src/services/pdf_service.ts` — 490 LOC.
- `apps/backend/src/intelligence/research_engine.ts` — 476 LOC.

Major dependencies genuinely present:

- Fastify and PostgreSQL `pg`
- Playwright
- Bull 4 and ioredis—not BullMQ
- PDFKit
- Fuse.js and `leven`
- Axios and Cheerio
- JWT
- Next.js and React
- FastAPI
- sentence-transformers, scikit-learn, and RandomForest
- optional Ollama

There is no conventional account system, ORM, payment system, subscription enforcement, comprehensive OpenAPI implementation, or serious test framework.

## 4. Architecture map

```text
Next.js browser
   |
   | unauthenticated POST /scan
   v
995-line Fastify entrypoint
   |
   +--> ScanRepository --> PostgreSQL / in-memory Map
   |
   +--> USE_BULL_QUEUE=false --> setImmediate(processScanInline)
   |
   +--> USE_BULL_QUEUE=true --> Bull/Redis --> scan.worker
                                     |
                                     +--> timed inline fallback
   |
   v
CrawlerService
   |
   +--> BrowserPool --> shared Chromium process --> isolated contexts/pages
   +--> six-entry tracker_db substring matcher
   +--> fire-and-forget unknown-cookie research
   |
   v
AnalyzerService
   |
   +--> PostgreSQL cookie_signatures
   +--> PostgreSQL regex patterns
   +--> Fuse.js + Levenshtein
   +--> 36-entry legacy database
   +--> BusinessContextAnalyzer
   +--> remediation_estimator
   |
   v
ScanRepository JSONB findings + PDFKit report
   |
   v
Public polling/report/PDF endpoints --> Next.js report/dashboard
```

### Good decisions

- Browser contexts are isolated per scan.
- Pages and contexts are closed in `finally` blocks.
- SQL queries are parameterized.
- PDF failure is nonfatal.
- Multi-page crawl is same-origin and bounded.
- Queue jobs have retry/backoff/timeouts.
- Reports use a more cautious regulatory-context module rather than the dead numeric calculator.

### Bad or unnecessary decisions

- `apps/backend/src/index.ts` is simultaneously the composition root, route module, auth service, job fallback manager, scan orchestrator, health checker, migration runner, and operational dashboard.
- Queue objects and Redis connections are instantiated even when `USE_BULL_QUEUE=false`.
- Runtime DDL, standalone SQL migrations, and migration scripts compete as schema authorities.
- There are two DB pool implementations.
- There are multiple cookie databases and multiple research systems.
- There are several unused “enterprise” engines.
- Queue fallback and stale-state reconciliation are patches around unreliable execution rather than an idempotent job design.
- Environment-driven combinations create many untested architectures.
- In-memory mode loses all data on restart and is process-local.

No clear circular import failure was observed, but there is strong bidirectional coupling: repository types import crawler/analyzer types while services depend on repositories and DB globals.

## 5. End-to-end scan flow

### User to frontend

The landing page calls unauthenticated `POST /scan` in `apps/web/src/app/page.tsx:93` and immediately redirects to `/report?id=<scanId>`.

### Validation

`apps/backend/src/index.ts:435` calls `validateScanUrl()`.

`apps/backend/src/utils/urlValidator.ts:66` checks:

- URL length and syntax;
- HTTP/HTTPS scheme;
- obvious literal localhost/private IPs;
- credentials;
- a small blocked-port list;
- a simplistic alphabetic TLD regex.

It does not resolve DNS, pin addresses, validate every redirect, or inspect resolved IPv4/IPv6 ranges.

### Persistence

`ScanRepository.create()` inserts a queued scan. Its `_userIdOrNull` argument is discarded in `apps/backend/src/data/scan_repo.ts:222`. Even API-key scans are not actually associated with an owner.

### `USE_BULL_QUEUE=false`

`setImmediate()` calls `processScanInline()` inside the API process.

Failures are logged and the scan is marked failed. A server restart loses active inline work. There is no retry, durable lease, recovery, admission queue, or per-host concurrency control.

### `USE_BULL_QUEUE=true`

`CrawlerService.enqueue()` adds a Bull job. The scan worker performs:

- status to processing;
- crawler initialization;
- crawl;
- analysis;
- status to completed;
- PDF generation;
- fire-and-forget “auto-training.”

The API also schedules a 75-second inline fallback by default. If queue state is missing, failed, or still at zero progress, it clears `queue_job_id` and executes the same scan inline.

There is no database compare-and-set lock preventing the Bull worker and fallback from both scanning and writing the same row.

### Playwright

`apps/backend/src/services/crawler_service.ts:111` acquires a context from `browser.pool.ts`.

For each page:

- request events capture only resource type `script`;
- `page.goto(..., waitUntil: 'domcontentloaded')` runs;
- the crawler waits an unconditional three seconds;
- all context cookies are collected;
- same-origin anchor URLs are discovered;
- the page closes.

It does not revalidate the navigation’s final URL or each redirect/address.

### Identification

`apps/backend/src/services/analyzer_service.ts:230` tries:

1. exact DB lookup;
2. database regex query;
3. Fuse fuzzy search plus Levenshtein-derived confidence;
4. bundled fallback matcher;
5. research queue.

A pattern lookup failure is silently downgraded to later methods. A cache-load failure creates an empty matcher.

### Analysis and score

Only three score components exist:

- high-risk cookie signature present: `+50`;
- medium-risk cookie signature present: `+30`;
- recognized script request present: `+30`.

Each applies once regardless of count; score caps at 100. Business context is attached but does not influence the live score.

### AI

Unknown-cookie research is started after the crawler result is constructed and is not awaited:

```ts
this.researchUnknownCookies(...).catch(...)
```

Therefore AI cannot change the current identification, risk score, report, or PDF.

### Result, PDF, and frontend

The entire scan and report are stored in `scans.findings` JSONB. PDFKit writes a report file. The frontend polls public `GET /scan/:id` every three seconds and downloads from public `GET /scan/report/:id/pdf`.

Failure and fallback points include DB failure, Redis connection failure, queue stall, pool-capacity race, missing Chrome channel, browser/navigation timeout, empty signature cache, regex DB error, PDF failure, research failure, AI failure, API restart, duplicate fallback execution, and stale scans being marked failed while work may still be active.

## 6. Feature verification matrix

| Claim | Verdict | Evidence |
|---|---|---|
| Real website crawling | **REAL** | BFS same-origin crawling in `CrawlerService.scanUrl()` |
| Playwright execution | **REAL** | Chromium context/page navigation |
| Cookie capture | **REAL/PARTIAL** | `context.cookies()` after a fixed wait; no pre/post-consent comparison |
| Third-party script detection | **PARTIAL** | Captures all scripts, recognizes only six families |
| General tracker detection | **MISLEADING** | Does not inspect fetch/XHR/images/beacons/storage/data transmission |
| 300+ cookie signatures | **BROKEN/MISLEADING** | 36 live fallback entries; 95-entry “COMPLETE” object is unused |
| 150+ tracker signatures | **BROKEN** | Exactly six entries in `tracker_db.ts` |
| Exact matching | **REAL** | Case-insensitive cache lookup |
| Regex matching | **REAL/PARTIAL** | PostgreSQL `~*`; depends on populated `cookie_patterns` |
| Fuzzy matching | **REAL** | Fuse.js |
| Levenshtein matching | **REAL/PARTIAL** | Used for confidence; legacy matcher also uses it |
| Unknown-cookie research | **PARTIAL/BROKEN** | Two competing systems; asynchronous; unreliable source inference |
| AI classification | **PARTIAL/MISLEADING** | Unknown research only; does not affect current scan |
| sentence-transformers | **PARTIAL** | Imported and model loaded when available |
| RandomForest | **PARTIAL/BROKEN** | Code exists; no classifier or dataset checked in |
| Ollama integration | **PARTIAL** | Optional llama3 call; specialized model is disconnected |
| Auto-training | **MOCK/MISLEADING** | Appends JSON and logs; no training |
| GDPR analysis | **PARTIAL** | Generic contextual mappings, no applicability/consent evidence |
| CCPA analysis | **PARTIAL** | Theoretical exposure text only |
| HIPAA analysis | **NOT FOUND** in live report | Healthcare hostname heuristics are context only |
| Industry detection | **MOCK/PARTIAL** | Based mainly on hostname substrings |
| Business-context analysis | **PARTIAL/MISLEADING** | Static rules and invented-looking enforcement claims |
| Risk scoring | **REAL but crude** | Fixed 50/30/30 scoring |
| Financial exposure | **PARTIAL** | Live report contains statutory context, not a real estimate |
| Numeric financial calculator | **DEAD and incorrect** | `real_financial_calculator.ts` has no live importer |
| PDF generation | **REAL** | PDFKit service |
| Scan history | **REAL but public/global** | `/scans` returns all rows |
| Authentication | **PARTIAL/INSECURE** | One shared configured admin account |
| Authorization | **BROKEN** | Scan/report routes public; ownership absent |
| Rate limiting | **PARTIAL** | Process-local, URL-specific buckets |
| PostgreSQL persistence | **REAL/PARTIAL** | Real pool and JSONB storage; schema drift |
| Redis | **REAL** | ioredis |
| BullMQ | **NOT FOUND** | Uses Bull 4 |
| Workers | **REAL** | Scan and research workers |
| Retries | **PARTIAL** | Bull retries and limited DB/callback retries |
| Queue fallback | **REAL but unsafe** | Can duplicate work |
| Bull Board | **REAL but public** | `/admin/queues` |
| Browser pooling | **PARTIAL** | One browser, context counter; no wait queue or mutex |
| API documentation | **MOCK/PARTIAL** | Static frontend docs, no generated OpenAPI contract |
| Admin functionality | **PARTIAL/MOCK** | Metrics page partly wired; settings simulated |
| Settings | **MOSTLY MOCK** | Save/password/profile settings do not persist |
| Pricing | **STATIC** | No checkout, billing, entitlements, or quotas |
| Load tests | **MOCK/WEAK** | One console script, no assertions or test runner |
| Health checks | **REAL/PARTIAL** | DB/Redis/AI probing; “intelligence active” hardcoded |
| Stack scripts | **REAL/PARTIAL** | Operational scripts exist; not proof of readiness |

## 7. Security findings

### CRITICAL — SSRF through DNS and redirects

`validateScanUrl()` validates hostname text only. It does not resolve and validate A/AAAA records or pin the approved address. Playwright follows redirects without revalidation.

Affected files/functions:

- `apps/backend/src/utils/urlValidator.ts:66` — `validateScanUrl()`
- `apps/backend/src/services/crawler_service.ts:191` — `scanSinglePage()`

Attack paths include:

- attacker-controlled DNS resolving to loopback, RFC1918, or link-local addresses;
- public URL redirecting to metadata or an internal service;
- DNS rebinding;
- IPv6 ULA/link-local/mapped addresses;
- internal services on allowed ports.

**Fix:** resolve every hostname, reject all non-global IPs, revalidate and pin every navigation/redirect/request, block metadata ranges, use network egress isolation, and run scanners in disposable containers with no internal network access.

### CRITICAL — Public arbitrary browser execution

`POST /scan` is unauthenticated. A remote user can cause costly browser work and arbitrary public navigation. The rate limiter is weak and process-local.

**Fix:** require authenticated and authorized tenants, quotas, durable distributed rate limiting, scan budgets, concurrency limits, and egress isolation.

### CRITICAL — Default shared admin credentials and JWT secret

Defaults include `admin@phoxsee.local`, `admin123`, and a published development JWT secret in `apps/backend/src/index.ts` near line 60.

**Fix:** refuse production startup if secrets/passwords are absent or weak; use a real identity provider or securely hashed user credentials; rotate secrets.

### HIGH — Public reports, history, PDFs, and IDOR

These routes lack `requireSimpleAuth()`:

- `/scans`
- `/scan/:id`
- `/report?id=`
- `/scan/report/:id/pdf`
- `/scan/status/:jobId`
- `/queue/metrics`

UUIDs reduce guessing but are not authorization. IDs can leak via URLs, logs, referrers, callbacks, screenshots, or support interactions.

**Fix:** enforce tenant ownership at query and route level; return only the caller’s records; use short-lived signed PDF URLs.

### HIGH — Public Bull Board

`/admin/queues` is registered without auth in `apps/backend/src/index.ts` near line 215. It exposes targets, job state, failures, and operational details.

**Fix:** place it on a private management listener or enforce administrator authentication and network ACLs.

### HIGH — Callback SSRF

API-key users can supply arbitrary `callbackUrl`; `apps/backend/src/services/callback_service.ts:25` posts to it without URL or address validation.

**Fix:** reuse hardened outbound validation, HTTPS-only allowlists, address pinning, and egress restrictions.

### HIGH — Chrome sandbox disabled

`apps/backend/src/services/browser.pool.ts` launches Chrome with `--no-sandbox` and `--disable-setuid-sandbox` while visiting hostile pages.

**Fix:** run Chromium sandboxed inside an unprivileged, disposable workload with seccomp/AppArmor, limited filesystem, memory/CPU, and network access.

### HIGH — Broken resource ownership

`ScanRepository.create()` ignores user ID. API-key reads use only scan ID. API-key `toggle/delete` and scheduled-scan deletion use only resource ID.

**Fix:** persist `user_id`, enforce `WHERE id=$1 AND user_id=$2`, and return 404 on ownership mismatch.

### HIGH — Queue fallback duplicate execution

The timeout fallback does not acquire an atomic DB lease and does not cancel or lock the Bull job.

**Fix:** use a unique deterministic job ID plus a transactional scan-state version/lease; only one executor may transition queued to processing.

### MEDIUM findings

- Rate limiting uses `request.ip + request.url`, allowing path/job-ID variation and losing state on restart.
- There are no global or per-target domain concurrency/rate limits.
- The tolerant JSON parser accepts malformed JSON, URL-encoded data under JSON content type, or raw strings.
- Scheduled scans can be duplicated by multiple API replicas because due rows are not claimed with `FOR UPDATE SKIP LOCKED`.
- Browser pool capacity checks are non-atomic.
- Browser/context creation timeouts reject promises without cancelling the underlying operation.
- Outbound requests may log callback and target URLs containing sensitive query parameters.
- Full findings and target URLs are stored indefinitely with no retention control.
- CORS allows credentials while authentication uses localStorage bearer tokens, increasing XSS impact.
- API scopes and expiration fields exist but are not enforced.
- The research worker can automatically mark scraped/inferred data “verified.”
- No dependency audit or automated vulnerability scanning is configured.

### LOW and positive observations

- Primary SQL operations are parameterized; no direct SQL injection was found.
- No command injection path was found in request handling.
- React’s normal escaping reduces direct stored/reflected XSS risk.
- PDFKit writes text rather than rendering arbitrary HTML.
- Credential-bearing scan URLs are rejected.

## 8. Compliance-logic findings

The live analyzer has improved wording such as “may,” “depends,” and “technical observation.” Its labels still exceed its evidence:

- `violations` is the data structure name for observations that explicitly may not be violations.
- Advertising cookie presence causes a HIGH score without checking consent, jurisdiction, purpose, or actual behavior.
- Analytics presence adds 30 regardless of whether it is consent-exempt, configured without identifiers, or loaded after valid consent.
- Any recognized third-party script adds 30 even for legitimate or necessary services.
- The scanner never observes a consent interaction.
- It cannot determine GDPR territorial scope or lawful basis.
- It cannot determine whether CCPA thresholds apply or whether a transfer is a sale or sharing.
- It cannot determine HIPAA covered-entity/business-associate status or whether PHI is transmitted.
- Healthcare industry detection is derived from hostname strings such as `health`, `patient`, or `clinic`.
- Cookie databases attach GDPR articles and consent requirements as static cookie-name properties.
- A cookie’s category may vary by deployment and configuration.
- Server-side trackers, CNAME cloaking, fingerprinting, pixels, XHR/fetch, storage, and post-interaction cookies create major false negatives.
- Fuzzy matching creates false positives by assigning known vendors/purposes to similar session/authentication names.

Technical conclusion: use language such as **“observed technology,” “requires review,” and “potential control gap.”** Do not present `riskScore` as compliance status or render a low score as “Compliant,” as the dashboard currently does.

## 9. Financial-calculator findings

### Live implementation

The active code is `apps/backend/src/intelligence/remediation_estimator.ts`.

It does not calculate a monetary amount. It displays statutory maximum context:

- GDPR: up to EUR 20M or 4% global turnover;
- CCPA: USD 100–750 per consumer per incident;
- ePrivacy penalties vary.

This is safer, but the CCPA citation is still misleading: the private statutory-damages provision relates to specified security breaches, not generic third-party scripts or opt-out failures.

### Dead numeric implementation

`apps/backend/src/intelligence/real_financial_calculator.ts` is not imported by the production path.

Its formulas are unsound:

- GDPR basic: turnover × 2%.
- GDPR severe: turnover × 4%.
- Repeat: turnover × **6%**, which is invented.
- Fine minimum: base × 0.5.
- Fine maximum: base × 1.5, which can exceed the claimed statutory percentage.
- Company-size multipliers are invented.
- Cooperation and mitigation reductions of 30%/20% are invented.
- CCPA adds USD 2,500/7,500 enforcement penalties to USD 250 per California user.
- It combines GDPR and CCPA without currency or legal-concept normalization.

Example: a USD 50M “repeat” company produces a USD 3M base and up to USD 4.5M, despite the module claiming percentage maxima. A site with 100,000 California users gets approximately USD 25M CCPA exposure merely from assumed users, even though the scanner has no breach evidence or affected-consumer count.

**Recommendation:** delete the numeric calculator. Retain a carefully reviewed regulatory-context section, clearly separated from findings and with no implied probability or estimated fine.

## 10. Cookie intelligence findings

Measured datasets:

- `REAL_COOKIE_DATABASE`: **36 entries**.
- `COMPLETE_COOKIE_DATABASE`: **95 keys**.
- `KNOWN_TRACKERS`: **6 entries**.
- Legacy regex patterns: **10**.
- Training JSON: **13 rows**.

The 95-entry “COMPLETE” database includes generated-looking names such as `hipaa_marker`, `patient_id`, `sox_audit`, `fraud_score`, and `pci_token`. These look like speculative examples, not a defensible intelligence corpus.

Critical design defects:

- `seedCookieSignatures()` merely logs that signatures were loaded and performs no insert.
- `COMPLETE_COOKIE_DATABASE` is imported into `scan_repo.ts` but otherwise unused.
- Wildcards such as `_ga_*` are ordinary strings, so exact matching never treats `*` as a wildcard.
- Fuzzy search across name, purpose, company, and category increases accidental matches.
- Generic regexes containing `session`, `auth`, or `token` can label arbitrary first-party security cookies.
- Confidence is algorithm similarity, not calibrated probability.
- Runtime DDL defaults rows to `verification_status='verified'`.
- If no rows are verified, the analyzer silently treats every row as usable.
- Research evidence is based partly on search result presence and page substring checks.
- The research worker can auto-verify above 70 based on arbitrary additive confidence components.
- Source presence does not prove that a source describes the same cookie or deployment.
- There is no reviewer, source snapshot, verification date, jurisdiction, or versioned provenance model.
- Staleness is not operationally managed.

The AI classifier adds little value and can make the database worse by turning uncalibrated guesses into “solved” records.

## 11. AI/ML findings

The Python files compile syntactically, but the ML product claim is largely misleading.

- No `cookie_classifier.pkl` exists.
- No `cookie_dataset.csv` exists.
- `RealCookieAI` tries to load `all-MiniLM-L6-v2` during construction.
- If the ML stack exists but the CSV does not, `train_new_model()` returns `DummyClassifier`.
- In that state, `runtime_info()` still reports `mode='ml'`.
- DummyClassifier predicts `unknown`; its probability array is arbitrary.
- If a RandomForest were trained, `predict_proba()[0][-1]` is not necessarily the probability of the predicted class.
- There is no train/test split, cross-validation, held-out evaluation, class balance analysis, calibration, model versioning, or reproducibility seed.
- Sentence embeddings for short opaque cookie names are questionable features.
- Ollama asks llama3 to speculate about a cookie name and is not grounded in validated evidence.
- `specialized_phoxsee_model.py` is disconnected.
- `auto_trainer.py` is a separate SQLite skeleton.
- TypeScript “auto-training” appends circular scan outputs to JSON and never retrains anything.
- AI failure returns an empty array and is silently nonfatal.
- AI runs after the scan result is already fixed.

Verdict: **AI classification is PARTIAL/MISLEADING; auto-training is MOCK.** Remove AI claims until a curated dataset, rigorous evaluation, calibrated uncertainty, and human-review workflow exist.

## 12. Frontend findings

| Screen | Reality |
|---|---|
| Landing/scan | Functional submission, but claims consent/disclosure/security analysis the backend does not perform |
| Report | Functional polling/rendering/PDF download; unauthenticated |
| Dashboard | Fetches real global scans; labels low-score results “Compliant” |
| Login | Functional shared-admin JWT login |
| Admin overview | Partly wired to queue metrics and global scans |
| Admin settings | Mock; `handleSave()` only delays and displays success |
| User profile | Mock save; no backend profile model |
| Password change | Simulated/disconnected |
| API keys | Real CRUD, but mutation authorization is incomplete |
| Pricing | Static marketing; no billing or plan enforcement |
| Docs | Static documentation; some claims overstate implementation |
| Integrations | Static examples plus copy control; API-key scan endpoint is real |
| Scheduled scans UI | Backend exists, but product integration is incomplete |
| Charts/metrics | Calculated from all returned scans, not tenant-isolated analytics |

Authentication is stored in localStorage. UI route guards do not secure backend resources.

## 13. Backend findings

- `index.ts` is an oversized composition root and route/orchestration module.
- Its tolerant JSON parser converts malformed requests into alternate structures instead of returning 400.
- `processScanInline()` and `processScanInlineWebhook()` duplicate the pipeline.
- Worker processing contains a third implementation of essentially the same pipeline.
- PDF data sets `topCookies: []`, so cookie output is incomplete.
- A scan can be marked completed before PDF completion.
- `withTimeout()` does not cancel underlying crawl, analysis, or DB work.
- A timed-out job may keep running and later mutate state.
- Scheduler and interval shutdown handling are incomplete.
- SIGINT handling is absent; only worker SIGTERM closes the browser.
- The browser uses installed Chrome via `channel:'chrome'`, making deployment dependent on a system browser.
- The pool rejects immediately at capacity instead of queueing.
- Error handling frequently logs and silently falls back, hiding systemic failures.

## 14. Database findings

Runtime tables:

- `scans`
- `scheduled_scans`
- `cookie_signatures`
- `cookie_patterns`
- `cookie_research_queue`
- `cookie_research`
- `api_keys`

Standalone migration-only tables:

- `cookie_sightings`
- `cookie_companies`

Problems:

- Runtime migration defines `gdpr_articles JSONB`; migration 002 defines `TEXT[]`.
- Runtime migration defines pattern `examples JSONB`; migration 002 defines `TEXT[]`.
- Runtime default verification status is `verified`; SQL migration default is `unverified`.
- Runtime confidence is float default 100; migration confidence is integer default 0.
- Checked-in migrations do not create `scans`, `scheduled_scans`, `api_keys`, or `cookie_research_queue`; those rely on application startup.
- User ID is declared in `ScanRecord` but absent from runtime `scans` DDL and ignored by `create()`.
- Findings combine scan evidence, report, callback metadata, and build-gate metadata in one JSONB column.
- The API-key callback path temporarily overwrites `findings`, then completion overwrites it again.
- Few meaningful foreign keys exist.
- API-key mutation and scheduled deletion do not constrain user ID.
- Scheduler selection has no transactional row claiming.
- `cleanupOldResearch()` deletes from nonexistent `research_queue`, not `cookie_research_queue`.
- Dead monitoring modules query nonexistent `domain` and `duration_ms` scan columns.
- No explicit schema version table or transaction surrounds runtime migration sequences.
- Seed logic is a no-op.

## 15. Queue/worker findings

### `USE_BULL_QUEUE=false`

- Work runs in the API process.
- There is no durable retry.
- API restart loses active work.
- Multiple requests can exceed browser capacity.
- Redis/Bull are still instantiated at module import.
- In-memory mode cannot share state with another process.
- This mode is suitable only for local development.

### `USE_BULL_QUEUE=true`

- Bull 4 is used, despite “BullMQ” claims.
- API defaults to importing the worker in-process.
- Running a separate worker while leaving `INLINE_SCAN_WORKER=true` creates additional processors.
- Concurrency is process-local; each worker has its own browser pool limit.
- Jobs retry twice.
- Worker timeout does not cancel browser activity.
- Completed jobs are removed immediately, weakening diagnostics/status lookup.
- Startup marks every active job failed, which may mishandle legitimate work during overlapping deployment.
- Inline fallback after 75 seconds can race the real worker.
- Clearing DB `queue_job_id` does not cancel the Bull job.
- The fallback uses `DEPTH_PRESETS.quick`, discarding requested crawl configuration.
- Stale status is partly driven by clients polling `/scan/:id`.
- Scheduler always queues work, even if `USE_BULL_QUEUE=false`.
- Research jobs are produced, but the research worker is not reliably supervised by the main runtime.
- Bull Board is public.

The inline fallback design is **not safe**.

## 16. Testing findings

There is one test-like file: `apps/backend/tests/load.test.js`.

It:

- starts ten scans against `example.com`;
- logs results;
- waits five seconds;
- prints metrics;
- says “passed” if initial HTTP calls resolve.

It has no test framework, assertions, cleanup, completion polling, or reliable failure exit behavior. It incorrectly says “BullMQ.”

The UI smoke script:

- finds the first input and broadly matches nearly any button;
- suppresses navigation and click errors;
- treats rendered page content as success;
- does not verify scan completion or report correctness.

Not tested:

- SSRF and redirects;
- cookie capture;
- tracker accuracy;
- browser lifecycle;
- analyzer scoring;
- PDF contents;
- authentication/authorization;
- IDOR;
- PostgreSQL migrations;
- schema drift;
- Bull retries and stalls;
- duplicate fallback;
- scheduler races;
- callbacks;
- AI quality;
- frontend behavior;
- error cases.

Approximate automated confidence: **5%**.

## 17. Dead, mock, and duplicate code

Strong AI-agent artifacts include:

- `cookie_database.ts`
- `cookie_database_COMPLETE.ts`
- `real_cookie_database.ts`
- `real_pattern_matcher.ts`
- `real_financial_calculator.ts`
- `exposure_calculator.ts`
- `risk_scorer.ts`
- `industry_compliance.ts`
- `analytics_engine.ts`
- `business_integrations.ts`
- `visualization_engine.ts`
- `performance_optimizer.ts`
- `health_monitor.ts`
- `update_manager.ts`
- `enforcement_database.ts`
- two database-pool implementations;
- two unknown-cookie research systems;
- TypeScript and Python “auto-training” systems;
- duplicated inline/webhook/worker scan pipelines;
- `loader.js` explicitly described as “Mock CDN” and returning disabled code;
- heatmap returning `[]`;
- business opportunities returning `[]`;
- risk-score endpoint using hardcoded default company data;
- settings screens that show success without persistence;
- large static compliance/enforcement narratives;
- filenames containing `real_` and `COMPLETE`;
- claims around “verified” data without a review process.

Most intelligence modules are not imported from the live server or scan path. This is feature-volume inflation: many named subsystems, little integrated behavior.

## 18. Runtime, build, and test results

Executed:

- Backend TypeScript build: **passed with exit code 0**.
  - Caveat: the build uses `--noEmitOnError false`, allowing output despite type errors.
- Python `py_compile` for all four Python files: **passed**.
- Model artifact check:
  - `cookie_classifier.pkl`: absent.
  - `cookie_dataset.csv`: absent.
- Frontend production build: **timed out/stalled after more than three minutes with no useful output**.
- URL-validator cases:
  - rejected literal localhost, IPv4, alternate numeric loopback, mapped IPv6, and credential URLs;
  - accepted `https://example.com`;
  - these tests do not address DNS/redirect SSRF.
- Backend in-memory smoke startup: **failed to become healthy**; the process exited without useful redirected output.
- Safe public scan: **not completed** because the backend did not start reliably.
- Lint: not meaningfully runnable; frontend uses obsolete/incompatible `next lint` workflow.
- Root `npm test`: configured to print “no test specified” and fail.
- Database migrations were not applied because no disposable verified PostgreSQL target was available.
- The supplied root was not recognized as a Git worktree, so tracked-secret status could not be verified.
- `.env` exists at repository root and contains operational/auth/database secret variables. Values were not exposed.

Build and smoke checks generated ordinary `dist` output and temporary audit smoke logs under the backend directory; no production data was modified.

## 19. Production-readiness score

Engineering estimates:

- **Genuinely working: 35%**
- **Partially working: 25%**
- **Mock/dead/misleading: 40%**
- **Production-ready: 12%**
- **Test coverage/confidence: 5%**

The 35% reflects real crawling, collection, limited matching, persistence, queues, PDFs, and UI rendering. The low production score reflects critical SSRF, public data, weak authorization, unsafe browser execution, duplicate jobs, schema drift, no dependable runtime smoke result, and almost no tests.

Current maturity: **prototype**.

It is not a functional MVP because the primary security and tenancy boundaries are unsafe, result accuracy is insufficient, and operating behavior is not reliably verified.

## 20. Commercial-readiness assessment

- **Can I safely deploy this publicly today?** No.
- **Can real customers use it?** Only in a controlled private demo with explicit warnings.
- **Can I charge for it today?** Not responsibly as a compliance scanner. Possibly as a bespoke prototype engagement with strict contractual limitations.
- **Can an agency use it?** Only as a preliminary cookie-observation aid, never as an audit authority.
- **Can a privacy consultant rely on it?** No. They may use raw evidence as one input and independently verify everything.
- **Can an enterprise rely on it?** Absolutely not.

What would be embarrassing in due diligence:

- six trackers behind a “150+” claim;
- 36 live bundled cookie signatures behind “300+”;
- a “COMPLETE” database that is not used;
- no real automated tests;
- public Bull Board and reports;
- default admin password and JWT secret;
- no tenant ownership;
- DNS/redirect SSRF;
- Chrome `--no-sandbox`;
- fake auto-training and disconnected AI;
- static pricing/settings;
- dead “enterprise intelligence” modules;
- a production build configured to emit despite type errors;
- failed runtime smoke startup.

Legal and reputational risks:

- calling observations “violations”;
- displaying “Compliant” based on a narrow scan;
- presenting statutory damages as exposure from unrelated findings;
- incorrectly implying HIPAA/GDPR/CCPA applicability;
- exposing customer targets and reports;
- letting attackers use infrastructure to reach internal services;
- automatically “verifying” guessed cookie classifications.

Five biggest buyer-rejection reasons:

1. Critical SSRF and unsafe browser isolation.
2. No real tenant authorization or report confidentiality.
3. Intelligence claims materially exceed the dataset and evidence.
4. Queue/runtime reliability and schema management are not trustworthy.
5. No credible automated security, crawler, integration, or regression testing.

## 21. P0/P1/P2/P3 remediation roadmap

### P0 — Must fix before public deployment

| Issue | Why it matters | Affected files | Recommended fix | Difficulty |
|---|---|---|---|---|
| DNS/redirect/callback SSRF | Internal network and metadata compromise | `urlValidator.ts`, `crawler_service.ts`, `callback_service.ts` | Resolve and pin global IPs; validate every redirect/request; isolate egress | LARGE |
| Public scan/report/history/PDF endpoints | Data exposure and browser abuse | `index.ts`, `scan_repo.ts` | Require auth; add tenant ownership to every query | LARGE |
| Public Bull Board/metrics | Operational and target disclosure | `index.ts` | Private listener or strict admin guard | SMALL |
| Default credentials/JWT secret | Immediate account compromise | `index.ts`, environment handling | Fail startup on defaults; real identity/password storage | MEDIUM |
| Chrome `--no-sandbox` | Host compromise risk from hostile pages | `browser.pool.ts`, deployment | Sandboxed disposable scanner workloads | LARGE |
| Duplicate queue fallback | Double scans, conflicting writes, cost amplification | `index.ts`, `scan.worker.ts` | Transactional lease/idempotency and cancellation | LARGE |
| Unbounded scan abuse | DoS and cost abuse | `index.ts`, rate limiter | Distributed tenant quotas and admission control | MEDIUM |
| Remove “Compliant” conclusions | Legally unjustified representation | dashboard/report/analyzer | Use “No selected signals detected” | SMALL |

### P1 — Must fix before accepting paying customers

| Issue | Why it matters | Affected files | Recommended fix | Difficulty |
|---|---|---|---|---|
| Establish one migration authority | Current schemas drift | migrations, `scan_repo.ts`, scripts | Versioned transactional migrations; remove runtime DDL | MEDIUM |
| Persist user/tenant IDs | Current API scans are ownerless | schema, repository, routes | Tenant FK and ownership filters | MEDIUM |
| Consolidate execution pipeline | Three implementations diverge | `index.ts`, worker | One idempotent scan orchestrator | MEDIUM |
| Fix browser pool concurrency/cancellation | Leaks and false capacity failures | `browser.pool.ts` | Semaphore, cancellation, browser crash recovery | MEDIUM |
| Fix scheduled scans | Jobs can stick or duplicate | `scheduler_service.ts` | Honor execution mode; transactional due-row claims | MEDIUM |
| Build a real test suite | Regressions are invisible | whole project | Unit, integration, browser, queue, DB, and security tests | LARGE |
| Establish intelligence provenance | “Verified” is not verified | cookie schemas/research | Human review, sources, timestamps, versions | LARGE |
| Remove numerical financial calculator | Misleading and legally unsound | `real_financial_calculator.ts` | Delete; legally review contextual text | SMALL |
| Harden secrets/logging/retention | Customer confidentiality | config/logger/DB | Secret manager, redaction, retention/deletion controls | MEDIUM |
| Make frontend build deterministic | Current build stalled | web configuration/dependencies | Diagnose build; clean-install CI | MEDIUM |

### P2 — Important product improvements

| Issue | Why it matters | Affected files | Recommended fix | Difficulty |
|---|---|---|---|---|
| Consent-state testing | Needed for meaningful cookie assessment | crawler/analyzer | Capture before/after explicit CMP interactions | LARGE |
| Expand tracker coverage responsibly | Six signatures are inadequate | `tracker_db.ts` | Curated versioned corpus and network-rule engine | LARGE |
| Detect non-script tracking | Major false negatives | crawler | XHR, fetch, image, beacon, storage, CNAME analysis | LARGE |
| Replace fuzzy vendor assertions | High false-match risk | analyzer/matcher | Conservative family matching and manual review | MEDIUM |
| Separate evidence from conclusions | Improves defensibility | analyzer/report/PDF | Evidence model with uncertainty and applicability gates | MEDIUM |
| Real OpenAPI contract | Static docs drift | API/docs | Generated schema validation and API tests | MEDIUM |
| Persist real settings or remove screens | Current UI is deceptive | settings pages | Implement supported settings only | MEDIUM |
| Real billing/plan enforcement or remove pricing | Pricing is fictional | pricing/backend | Billing, entitlements, quotas | LARGE |
| Research-worker lifecycle | Unknown jobs may remain unprocessed | stack scripts/workers | Supervised worker deployment and monitoring | MEDIUM |

### P3 — Nice-to-have improvements

| Issue | Why it matters | Affected files | Recommended fix | Difficulty |
|---|---|---|---|---|
| Break up giant entrypoint | Maintainability | `index.ts` | Route/plugins/service modules | MEDIUM |
| Remove dead intelligence modules | Reduces confusion and attack surface | `src/intelligence` | Delete or quarantine unused experiments | SMALL |
| Replace console logging | Observability | services/workers | Structured correlation IDs and metrics | SMALL |
| Better PDF evidence | Current top-cookie list is empty | PDF call sites | Pass exact cookie/script evidence and timestamps | SMALL |
| Accessibility/E2E UI tests | Product quality | web | Playwright UI assertions and accessibility checks | MEDIUM |
| Calibrated ML research | Only if data justifies it | AI | Curated labels, baselines, evaluation, abstention | LARGE |

## 22. Final answer: MAJOR REFACTOR

### Keep

- The basic Next.js scan/report experience.
- The Playwright crawling concept.
- PostgreSQL persistence.
- PDFKit reporting.
- The cautious regulatory-context direction.
- Exact-match-first cookie identification.

### Rebuild

- The scanner security boundary.
- Authentication, tenancy, and authorization.
- Queue and idempotency model.
- Migration strategy.
- Intelligence corpus and provenance.
- Compliance evidence model.
- Tests and CI.
- Runtime packaging.

### Delete or quarantine

- Fake auto-training.
- Dead financial calculator.
- Unused “enterprise intelligence” modules.
- Invented/generated cookie records.
- Mock settings and unsupported commercial claims.

The repository is not worthless, but the trustworthy core is much smaller than its surface area. It is a usable prototype surrounded by substantial AI-generated feature scaffolding.