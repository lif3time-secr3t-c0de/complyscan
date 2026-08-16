import fastify from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { CrawlerService } from './services/crawler_service';
import { AnalyzerService } from './services/analyzer_service';
import { ScanRepository } from './data/scan_repo';
import { PdfService } from './services/pdf_service';
import { ApiKeyRepository } from './data/apikey_repo';
import { CallbackService, CallbackPayload } from './services/callback_service';
import { SchedulerService } from './services/scheduler_service';
import { DEPTH_PRESETS, CrawlConfig, DepthPreset, ScanFrequency, resolveDepthPreset, frequencyToMs } from './config/crawl.config';
import { checkApiKeyRateLimit, cleanupRateLimitBuckets } from './middleware/rateLimiter';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import dotenv from 'dotenv';
import axios from 'axios';
import jwt, { SignOptions } from 'jsonwebtoken';
import pool from './db';
import { logger } from './utils/logger';
import { validateScanUrl } from './utils/urlValidator';

// Prefer app-local .env, then fall back to monorepo root .env.
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

const server = fastify({ logger: true });

// Tolerant JSON parser: accept string bodies and attempt lenient JSON parsing.
// This helps accept requests from varied clients (browsers, curl, containers)
// when Content-Type is set but payload may contain minor formatting differences.
server.addContentTypeParser('application/json', { parseAs: 'string' }, function (req, body, done) {
    // Coerce Buffer to string safely
    const rawBody = typeof body === 'string' ? body : (body ? body.toString('utf8') : '');
    try {
        const parsed = JSON.parse(rawBody);
        done(null, parsed);
        return;
    }
    catch (e) {
        try {
            // Strip BOM and surrounding whitespace then retry
            const cleaned = rawBody.replace(/^\uFEFF/, '').trim();
            if (!cleaned) {
                done(null, {});
                return;
            }
            try {
                const parsed2 = JSON.parse(cleaned);
                done(null, parsed2);
                return;
            }
            catch (e2) {
                // Fallback: attempt to parse urlencoded key=value pairs
                const kv: Record<string, string> = {};
                if (cleaned.includes('&') || cleaned.includes('=')) {
                    cleaned.split('&').forEach(pair => {
                        const [k, v] = pair.split('=');
                        if (k) kv[decodeURIComponent(k)] = decodeURIComponent((v || '').replace(/\+/g, ' '));
                    });
                    if (Object.keys(kv).length) {
                        done(null, kv as any);
                        return;
                    }
                }
                // As a last resort, provide the raw string under `raw` key
                done(null, { raw: cleaned } as any);
                return;
            }
        }
        catch (_err) {
            done(null, {});
            return;
        }
    }
});
const crawler = new CrawlerService();
const analyzer = new AnalyzerService();
const scanRepo = new ScanRepository();
const pdfService = new PdfService();
const apiKeyRepo = new ApiKeyRepository();
const callbackService = new CallbackService();
const schedulerService = new SchedulerService(scanRepo, crawler);
const useBullQueue = (process.env.USE_BULL_QUEUE || 'false').toLowerCase() === 'true';
const simpleAuthEnabled = (process.env.SIMPLE_AUTH_ENABLED || 'true').toLowerCase() === 'true';
const simpleAuthEmail = (process.env.SIMPLE_AUTH_EMAIL || 'admin@phoxsee.local').trim().toLowerCase();
const simpleAuthPassword = process.env.SIMPLE_AUTH_PASSWORD || 'admin123';
const jwtSecret = process.env.JWT_SECRET || 'phoxsee_jwt_secret_key_for_development_change_in_production';
const tokenTtl: SignOptions['expiresIn'] =
    (process.env.SIMPLE_AUTH_TOKEN_TTL as SignOptions['expiresIn']) || '24h';
const queueInlineFallbackMs = Math.max(0, Number(process.env.QUEUE_INLINE_FALLBACK_MS || 75000));
const queueFallbackScanIds = new Map<string, string>();

// Register CORS with explicit origins
server.register(cors, {
    origin: (process.env.ALLOWED_ORIGINS || 'http://localhost:3000').split(',').map(origin => origin.trim()),
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    credentials: true
});

// Basic in-memory rate limiting (protects scan endpoints)
const requestBuckets: Record<string, { count: number; windowStart: number }> = {};
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 45;

server.addHook('onRequest', async (request, reply) => {
    const key = `${request.ip}:${request.url}`;
    const now = Date.now();
    const bucket = requestBuckets[key] || { count: 0, windowStart: now };

    if (now - bucket.windowStart > WINDOW_MS) {
        bucket.count = 0;
        bucket.windowStart = now;
    }

    bucket.count += 1;
    requestBuckets[key] = bucket;

    if (bucket.count > MAX_REQUESTS) {
        reply.code(429).send({ error: 'Too many requests. Please try again shortly.' });
        return;
    }
});

// Register Static for PDF reports
server.register(fastifyStatic, {
    root: path.join(process.cwd(), 'reports'),
    prefix: '/reports/',
});

import { scanQueue } from './queue/scan.queue';
import { checkRedisHealth, redisConfig } from './queue/redis.config';
import { createBullBoard } from '@bull-board/api';
import { BullAdapter } from '@bull-board/api/bullAdapter';
import { FastifyAdapter } from '@bull-board/fastify';

function safeRedisUrl(input: string): string {
    try {
        const parsed = new URL(input);
        parsed.password = parsed.password ? '***' : '';
        return parsed.toString();
    } catch {
        return input;
    }
}

function safeUrl(input: string): string {
    try {
        const parsed = new URL(input);
        parsed.password = parsed.password ? '***' : '';
        return parsed.toString();
    } catch {
        return input;
    }
}

type AIHealthResponse = {
    status?: string;
    runtime?: any;
};

type AuthTokenPayload = {
    sub: string;
    email: string;
    role: 'admin';
    iat?: number;
    exp?: number;
};

function issueAuthToken(email: string): string {
    return jwt.sign(
        {
            sub: email,
            email,
            role: 'admin'
        },
        jwtSecret,
        { expiresIn: tokenTtl }
    );
}

function readBearerToken(headerValue?: string | string[]): string | null {
    if (!headerValue) return null;
    const raw = Array.isArray(headerValue) ? headerValue[0] : headerValue;
    const match = /^Bearer\s+(.+)$/i.exec(raw.trim());
    if (!match) return null;
    return match[1].trim();
}

async function requireSimpleAuth(request: any, reply: any): Promise<AuthTokenPayload | null> {
    if (!simpleAuthEnabled) {
        return {
            sub: 'public',
            email: 'public@phoxsee.local',
            role: 'admin'
        };
    }

    const token = readBearerToken(request.headers?.authorization);
    if (!token) {
        reply.status(401).send({ error: 'Authentication required' });
        return null;
    }

    try {
        const verified = jwt.verify(token, jwtSecret) as AuthTokenPayload;
        if (!verified?.email) {
            reply.status(401).send({ error: 'Invalid token' });
            return null;
        }
        return verified;
    } catch {
        reply.status(401).send({ error: 'Invalid or expired token' });
        return null;
    }
}

// Setup Bull Board
const serverAdapter = new FastifyAdapter();
createBullBoard({
    queues: [new BullAdapter(scanQueue)],
    serverAdapter: serverAdapter,
});
serverAdapter.setBasePath('/admin/queues');
server.register(serverAdapter.registerPlugin(), { prefix: '/admin/queues' });
logger.info(
    { queue: scanQueue.name, redisUrl: safeRedisUrl(redisConfig.url), useBullQueue, simpleAuthEnabled, queueInlineFallbackMs },
    'Queue configuration loaded'
);

// Start background workers
try {
    const inlineWorkerEnv = (process.env.INLINE_SCAN_WORKER || '').toLowerCase();
    const enableInlineWorker = inlineWorkerEnv ? inlineWorkerEnv === 'true' : true;

    if (useBullQueue && enableInlineWorker) {
        // Load worker that attaches to Bull queue.
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        require('./workers/scan.worker');
        logger.info('Inline scan worker enabled (set INLINE_SCAN_WORKER=false to disable)');
    } else if (!useBullQueue) {
        logger.info('Bull queue disabled (USE_BULL_QUEUE=false). Scans run in inline background mode.');
    } else {
        logger.info('Inline scan worker disabled (run npm run dev:worker in a separate terminal)');
    }
} catch (e) {
    server.log.warn({ err: e }, 'Failed to start scan worker');
}

async function processScanInline(scanId: string, url: string, crawlConfig?: CrawlConfig): Promise<void> {
    const startedAt = Date.now();
    try {
        await scanRepo.updateStatus(scanId, 'processing');
        await crawler.init();
        const scanResult = await crawler.scanUrl(url, crawlConfig);
        const report = await analyzer.analyze(scanResult);
        const scanDuration = Math.round((Date.now() - startedAt) / 1000);

        if (scanResult.pagesVisited) {
            await scanRepo.updatePagesVisited(scanId, scanResult.pagesVisited).catch(() => {});
        }

        await scanRepo.updateStatus(scanId, 'completed', scanResult, report, scanDuration);

        try {
            await pdfService.generateReport(scanId, {
                url: scanResult.url,
                scanDate: new Date().toLocaleDateString(),
                riskLevel: report.riskLevel,
                summary: report.summary,
                violationsCount: report.violations.length,
                violations: report.violations,
                topCookies: [],
                financialBlock: report.financialBlock,
                pagesScanned: scanResult.pagesScanned,
            });
        } catch (pdfError) {
            logger.warn({ err: pdfError, scanId }, 'PDF generation failed in inline mode (non-fatal)');
        }
    } catch (error) {
        logger.error({ err: error, scanId }, 'Inline scan processing failed');
        try {
            await scanRepo.updateStatus(scanId, 'failed');
        } catch (statusError) {
            logger.error({ err: statusError, scanId }, 'Failed to mark inline scan as failed');
        }
    }
}

function scheduleQueueInlineFallback(scanId: string, url: string, jobId: string): void {
    if (!queueInlineFallbackMs) return;

    setTimeout(async () => {
        try {
            const scan = await scanRepo.findById(scanId);
            if (!scan) return;
            if (scan.status === 'completed' || scan.status === 'failed') return;

            const queueStatus = await crawler.getJobStatus(jobId);
            const queueProgress = Number(queueStatus?.progress || 0);
            const shouldFallback =
                !queueStatus ||
                queueStatus.status === 'failed' ||
                ((queueStatus.status === 'queued' || queueStatus.status === 'processing') && queueProgress === 0);

            if (!shouldFallback) return;

            logger.warn(
                { scanId, jobId, queueStatus, fallbackAfterMs: queueInlineFallbackMs },
                'Queue stall detected. Switching scan to inline fallback processing.'
            );

            queueFallbackScanIds.set(jobId, scanId);
            await scanRepo.clearQueueJobId(scanId);
            const fallbackConfig: CrawlConfig = DEPTH_PRESETS.quick;
            processScanInline(scanId, url, fallbackConfig).catch((err) => {
                logger.error({ err, scanId, jobId }, 'Inline fallback scan failed');
            });
        } catch (err) {
            logger.error({ err, scanId, jobId }, 'Failed to evaluate queue fallback');
        }
    }, queueInlineFallbackMs);
}

server.get('/', async (request, reply) => {
    return {
        status: 'Phoxsee Enterprise API V1.1',
        monitoring: 'http://localhost:3001/admin/queues'
    };
});

server.get('/health', async (request, reply) => {
    const isRedisHealthy = await checkRedisHealth();
    let databaseStatus = 'disconnected';
    const aiServiceUrl = process.env.AI_SERVICE_URL || 'http://localhost:8000';
    let aiStatus: 'connected' | 'disconnected' = 'disconnected';
    let aiRuntime: any = null;

    try {
        await pool.query('SELECT 1');
        databaseStatus = 'connected';
    } catch (error) {
        server.log.error({ err: error }, 'Database health check failed');
    }

    try {
        const aiResp = await axios.get<AIHealthResponse>(`${aiServiceUrl}/health`, { timeout: 1500 });
        if (aiResp.status >= 200 && aiResp.status < 300) {
            aiStatus = 'connected';
            aiRuntime = aiResp.data?.runtime || null;
        }
    } catch {
        aiStatus = 'disconnected';
    }

    return {
        status:
            isRedisHealthy && databaseStatus === 'connected' && aiStatus === 'connected'
                ? 'healthy'
                : 'degraded',
        timestamp: new Date().toISOString(),
        services: {
            database: databaseStatus,
            redis: isRedisHealthy ? 'connected' : 'disconnected',
            ai: aiStatus,
            intelligence: 'active',
        },
        runtime: {
            aiServiceUrl: safeUrl(aiServiceUrl),
            ai: aiRuntime,
        },
    };
});

server.post('/auth/login', async (request: any, reply) => {
    if (!simpleAuthEnabled) {
        return reply.send({
            token: null,
            tokenType: 'Bearer',
            expiresIn: null,
            user: { email: 'public@phoxsee.local', role: 'admin' },
            authEnabled: false
        });
    }

    const email = String(request.body?.email || '').trim().toLowerCase();
    const password = String(request.body?.password || '');

    if (!email || !password) {
        return reply.status(400).send({ error: 'Email and password are required' });
    }

    if (email !== simpleAuthEmail || password !== simpleAuthPassword) {
        return reply.status(401).send({ error: 'Invalid credentials' });
    }

    const token = issueAuthToken(email);
    return reply.send({
        token,
        tokenType: 'Bearer',
        expiresIn: tokenTtl,
        user: {
            email,
            role: 'admin'
        },
        authEnabled: true
    });
});

server.get('/auth/me', async (request: any, reply) => {
    const auth = await requireSimpleAuth(request, reply);
    if (!auth) return;

    return reply.send({
        user: {
            email: auth.email,
            role: auth.role
        },
        authEnabled: simpleAuthEnabled
    });
});

// --- Scan Routes ---

interface ScanRequest {
    url: string;
    userId?: string;
    sessionId?: string;
    depth?: DepthPreset | string;
    maxPages?: number;
    frequency?: ScanFrequency;
}


server.post<{ Body: ScanRequest }>('/scan', async (request, reply) => {
    const { url, depth, maxPages, frequency } = request.body;

    const validation = validateScanUrl(url);
    if (!validation.valid) {
        return reply.status(400).send({ error: validation.error });
    }

    const normalizedUrl = validation.normalized!;

    // Resolve crawl configuration
    const preset = resolveDepthPreset(depth || 'quick');
    const crawlConfig: CrawlConfig = {
        ...preset,
        maxPages: maxPages ? Math.min(Math.max(Number(maxPages), 1), 1000) : preset.maxPages,
    };

    try {
        // 1. Create scan record
        const scanRecord = await scanRepo.create(normalizedUrl, null, request.body.sessionId, {
            crawlDepth: crawlConfig.maxDepth,
            maxPages: crawlConfig.maxPages,
            crawlFrequency: frequency || 'once',
        });

        if (useBullQueue) {
            try {
                // 2A. Enqueue using the DB UUID so worker updates the correct scan row
                const jobId = await crawler.enqueue(normalizedUrl, scanRecord.id, null, crawlConfig);
                try {
                    await scanRepo.setQueueJobId(scanRecord.id, String(jobId));
                } catch (queueIdError) {
                    logger.warn({ err: queueIdError, scanId: scanRecord.id, jobId }, 'Failed to persist queue job id');
                }
                logger.info({ scanId: scanRecord.id, jobId, url: normalizedUrl, crawlConfig }, 'Scan enqueued');
                scheduleQueueInlineFallback(scanRecord.id, normalizedUrl, String(jobId));

                return reply.send({
                    jobId,
                    scanId: scanRecord.id,
                    status: 'queued',
                    message: 'Scan added to Bull queue',
                    crawlConfig: {
                        maxDepth: crawlConfig.maxDepth,
                        maxPages: crawlConfig.maxPages,
                    },
                });
            } catch (queueError) {
                logger.error(
                    { err: queueError, scanId: scanRecord.id },
                    'Queue enqueue failed. Falling back to inline processing.'
                );

                setImmediate(() => {
                    processScanInline(scanRecord.id, normalizedUrl, crawlConfig).catch((err) => {
                        logger.error({ err, scanId: scanRecord.id }, 'Unhandled inline fallback scan error');
                    });
                });

                return reply.send({
                    jobId: `inline-${scanRecord.id}`,
                    scanId: scanRecord.id,
                    status: 'queued',
                    message: 'Queue unavailable. Scan accepted in inline fallback mode'
                });
            }
        }

        // 2B. Queue disabled: process scan in background inline mode.
        setImmediate(() => {
            processScanInline(scanRecord.id, normalizedUrl, crawlConfig).catch((err) => {
                logger.error({ err, scanId: scanRecord.id }, 'Unhandled inline scan processing error');
            });
        });

        return reply.send({
            jobId: `inline-${scanRecord.id}`,
            scanId: scanRecord.id,
            status: 'queued',
            message: 'Scan accepted (inline background mode)',
            crawlConfig: {
                maxDepth: crawlConfig.maxDepth,
                maxPages: crawlConfig.maxPages,
            },
        });
    } catch (error) {
        logger.error(error);
        return reply.status(500).send({ error: 'Failed to start scan' });
    }
});

server.get('/scan/status/:jobId', async (request: any, reply) => {
    const { jobId } = request.params;

    if (typeof jobId === 'string' && jobId.startsWith('inline-')) {
        const scanId = jobId.replace(/^inline-/, '');
        const scan = await scanRepo.findById(scanId);
        if (!scan) {
            return reply.status(404).send({ error: 'Job not found' });
        }

        const progress = scan.status === 'completed' ? 100 : scan.status === 'failed' ? 100 : 50;
        return reply.send({
            id: jobId,
            url: scan.target_url,
            status: scan.status === 'queued' ? 'queued' : scan.status === 'processing' ? 'processing' : scan.status,
            progress
        });
    }

    if (!useBullQueue) {
        return reply.status(404).send({ error: 'Bull queue mode is disabled. Use /scan/:id instead.' });
    }

    const fallbackScanId = queueFallbackScanIds.get(String(jobId));
    let scanFromDb = fallbackScanId ? await scanRepo.findById(fallbackScanId) : null;
    if (!scanFromDb) {
        scanFromDb = await scanRepo.findByQueueJobId(String(jobId));
    }

    if (scanFromDb) {
        const progress = scanFromDb.status === 'completed' ? 100 : scanFromDb.status === 'failed' ? 100 : 50;
        return reply.send({
            id: String(jobId),
            url: scanFromDb.target_url,
            status: scanFromDb.status,
            progress
        });
    }

    const status = await crawler.getJobStatus(jobId);

    if (!status) {
        return reply.status(404).send({ error: 'Job not found' });
    }

    return reply.send(status);
});

server.get('/queue/metrics', async (request, reply) => {
    const auth = await requireSimpleAuth(request, reply);
    if (!auth) return;

    const [waiting, active, completed, failed, delayed] = await Promise.all([
        scanQueue.getWaitingCount(),
        scanQueue.getActiveCount(),
        scanQueue.getCompletedCount(),
        scanQueue.getFailedCount(),
        scanQueue.getDelayedCount(),
    ]);

    return {
        queue: 'website_scan',
        waiting,
        active,
        completed,
        failed,
        delayed,
        timestamp: new Date().toISOString()
    };
});


server.get('/scan/report/:id/pdf', async (request: any, reply) => {
    const { id } = request.params;
    const fileName = `report_${id}.pdf`;
    const filePath = path.join(process.cwd(), 'reports', fileName);

    const scan = await scanRepo.findById(id);
    if (!scan) {
        return reply.status(404).send({ error: 'Scan not found' });
    }

    // Reports are public for this build (no per-user access control)

    if (!fs.existsSync(filePath)) {
        // If not pre-generated, try to generate it now if scan is complete
        if (scan.status === 'completed' && scan.findings) {
            const findings = typeof scan.findings === 'string' ? JSON.parse(scan.findings) : scan.findings;
            const report = findings.report;
            if (report) {
                await pdfService.generateReport(id, {
                    url: scan.target_url,
                    scanDate: new Date(scan.created_at).toLocaleDateString(),
                    riskLevel: report.riskLevel,
                    summary: report.summary,
                    violationsCount: report.violations.length,
                    violations: report.violations,
                    topCookies: [],
                    financialBlock: report.financialBlock,
                    pagesScanned: findings?.scan?.pagesScanned,
                });
            }
        } else {
            return reply.status(404).send({ error: 'PDF not ready or scan not found' });
        }
    }

    return reply.sendFile(fileName);
});

// Changed from /scans/:userId to /scans (Authenticated)
server.get('/scans', async (request, reply) => {
    const auth = await requireSimpleAuth(request, reply);
    if (!auth) return;

    // Return recent scans (no per-user filtering)
    const scans = await scanRepo.findAll(50);
    return reply.send(scans);
});

const isUuid = (s: string) => typeof s === 'string' && /^[0-9a-fA-F-]{36}$/.test(s);

server.get('/scan/:id', async (request: any, reply) => {
    const { id } = request.params;
    if (!id || !isUuid(id)) {
        return reply.status(400).send({ error: 'Invalid or missing scan id' });
    }
    try {
        let scan = await scanRepo.findById(id);
        if (!scan) return reply.status(404).send({ error: 'Scan not found' });

        // Keep DB status in sync with queue state to avoid "queued forever" scans.
        if ((scan.status === 'queued' || scan.status === 'processing') && scan.queue_job_id) {
            const queueStatus = await crawler.getJobStatus(String(scan.queue_job_id));
            const staleQueuedMs = Number(process.env.QUEUE_STALE_SCAN_MS || 600000);
            const staleProcessingMs = Number(process.env.QUEUE_STALE_PROCESSING_MS || 900000);
            const ageMs = Date.now() - new Date(scan.created_at).getTime();

            if (queueStatus?.status === 'processing') {
                if (scan.status === 'queued') {
                    await scanRepo.updateStatus(id, 'processing');
                    scan = await scanRepo.findById(id);
                } else if (ageMs > staleProcessingMs) {
                    await scanRepo.updateStatus(id, 'failed');
                    scan = await scanRepo.findById(id);
                }
            } else if (queueStatus?.status === 'failed') {
                await scanRepo.updateStatus(id, 'failed');
                scan = await scanRepo.findById(id);
            } else if (queueStatus?.status === 'queued') {
                if (ageMs > staleQueuedMs) {
                    await scanRepo.updateStatus(id, 'failed');
                    scan = await scanRepo.findById(id);
                }
            } else if (!queueStatus) {
                const staleLimit = scan.status === 'processing' ? staleProcessingMs : staleQueuedMs;
                if (ageMs > staleLimit) {
                    await scanRepo.updateStatus(id, 'failed');
                    scan = await scanRepo.findById(id);
                }
            }
        } else if (scan.status === 'queued' || scan.status === 'processing') {
            const isInline = !scan.queue_job_id || String(scan.queue_job_id).startsWith('inline-');
            const staleQueuedMs = isInline ? 120000 : Number(process.env.QUEUE_STALE_SCAN_MS || 600000);
            const staleProcessingMs = isInline ? 300000 : Number(process.env.QUEUE_STALE_PROCESSING_MS || 900000);
            const staleLimit = scan.status === 'processing' ? staleProcessingMs : staleQueuedMs;
            const ageMs = Date.now() - new Date(scan.created_at).getTime();
            if (ageMs > staleLimit) {
                await scanRepo.updateStatus(id, 'failed');
                scan = await scanRepo.findById(id);
            }
        }

        return reply.send({
            ...scan,
            findings: typeof scan.findings === 'string' ? JSON.parse(scan.findings) : scan.findings,
        });
    } catch (err) {
        server.log.error({ err }, 'Error fetching scan by id');
        return reply.status(500).send({ error: 'Internal error fetching scan' });
    }
});

// Legacy frontend route compatibility: some frontends request `/report?id=...`.
// Provide a simple JSON response mirroring `/scan/:id` for backward compatibility.
server.get('/report', async (request: any, reply) => {
    const id = (request.query as any)?.id;
    if (!id) return reply.status(400).send({ error: 'Missing id query parameter' });

    const scan = await scanRepo.findById(id);
    if (!scan) return reply.status(404).send({ error: 'Report not found' });

    return reply.send({
        ...scan,
        findings: typeof scan.findings === 'string' ? JSON.parse(scan.findings) : scan.findings,
    });
});

// Simple auth enabled via /auth/login + bearer token checks on protected routes.

// --- Admin Routes ---

// Admin user endpoints removed to eliminate account system

// --- Intelligence Routes ---

server.get('/api/intelligence', async (request, reply) => {
    const auth = await requireSimpleAuth(request, reply);
    if (!auth) return;

    return reply.send({ status: 'active', features: ['cookie_analysis', 'risk_scoring', 'compliance_reports'] });
});

server.get('/api/intelligence/industry-rules', async (request, reply) => {
    const auth = await requireSimpleAuth(request, reply);
    if (!auth) return;

    return reply.send({
        healthcare: { gdpr_articles: ['6', '9'], risk_factors: ['PHI data', 'patient tracking'] },
        finance: { gdpr_articles: ['6', '32'], risk_factors: ['financial data', 'transactions'] },
        ecommerce: { gdpr_articles: ['6', '7'], risk_factors: ['payment data', 'purchase history'] }
    });
});

server.post('/api/intelligence/risk-score', async (request: any, reply) => {
    const auth = await requireSimpleAuth(request, reply);
    if (!auth) return;

    const { websiteData, companyInfo } = request.body;
    const data = websiteData || { baseViolations: 4 };
    const info = companyInfo || { location: 'US-CA', industry: 'Healthcare', revenue: 5000000 };

    const baseScore = (data.baseViolations || 0) * 20;
    const industryMultiplier = info.industry === 'Healthcare' || info.industry === 'Finance' ? 1.5 : 1.0;
    const finalScore = Math.min(100, baseScore * industryMultiplier);

    return reply.send({
        riskScore: finalScore,
        riskLevel: finalScore > 70 ? 'HIGH' : finalScore > 40 ? 'MEDIUM' : 'LOW',
        factors: ['cookie_count', 'tracker_presence', 'industry_risk']
    });
});

server.get('/api/intelligence/business-opportunities', async (request, reply) => {
    const auth = await requireSimpleAuth(request, reply);
    if (!auth) return;

    return reply.send({ integrations: [] });
});

server.post('/api/intelligence/visualization/heatmap', async (request: any, reply) => {
    const auth = await requireSimpleAuth(request, reply);
    if (!auth) return;

    return reply.send({ heatmap: [] });
});

// Serve the loader script statically (Mock CDN)
server.get('/loader.js', async (request, reply) => {
    reply.type('application/javascript');
    return `/* Loader disabled in this build */`;
});

// --- API Key Management ---

server.get('/api/keys', async (request: any, reply) => {
    const auth = await requireSimpleAuth(request, reply);
    if (!auth) return;

    const keys = await apiKeyRepo.listByUser(auth.email);
    return reply.send(keys.map(k => ({
        id: k.id,
        name: k.name,
        keyPrefix: k.key_prefix,
        scopes: k.scopes,
        rateLimit: k.rate_limit,
        enabled: k.enabled,
        lastUsedAt: k.last_used_at,
        createdAt: k.created_at,
    })));
});

server.post('/api/keys', async (request: any, reply) => {
    const auth = await requireSimpleAuth(request, reply);
    if (!auth) return;

    const { name } = request.body || {};
    if (!name || typeof name !== 'string') {
        return reply.status(400).send({ error: 'Name is required' });
    }

    const { record, rawKey } = await apiKeyRepo.create(auth.email, name);
    return reply.status(201).send({
        id: record.id,
        name: record.name,
        keyPrefix: record.key_prefix,
        rawKey,
        message: 'Store this API key securely. It will not be shown again.',
    });
});

server.patch('/api/keys/:id', async (request: any, reply) => {
    const auth = await requireSimpleAuth(request, reply);
    if (!auth) return;

    const { id } = request.params;
    const { enabled } = request.body || {};
    if (typeof enabled !== 'boolean') {
        return reply.status(400).send({ error: 'enabled boolean is required' });
    }

    await apiKeyRepo.toggle(id, enabled);
    return reply.send({ success: true });
});

server.delete('/api/keys/:id', async (request: any, reply) => {
    const auth = await requireSimpleAuth(request, reply);
    if (!auth) return;

    const { id } = request.params;
    await apiKeyRepo.delete(id);
    return reply.send({ success: true });
});

// --- Scheduled Scan Management ---

server.get('/api/scheduled-scans', async (request: any, reply) => {
    const auth = await requireSimpleAuth(request, reply);
    if (!auth) return;

    const scans = await schedulerService.listScheduledScans(auth.email);
    return reply.send(scans);
});

server.post('/api/scheduled-scans', async (request: any, reply) => {
    const auth = await requireSimpleAuth(request, reply);
    if (!auth) return;

    const { url, depth, maxPages, frequency } = request.body || {};

    const validation = validateScanUrl(url);
    if (!validation.valid) {
        return reply.status(400).send({ error: validation.error });
    }

    const scheduled = await schedulerService.createScheduledScan({
        userId: auth.email,
        targetUrl: validation.normalized!,
        crawlDepth: DEPTH_PRESETS[depth as DepthPreset]?.maxDepth || 0,
        maxPages: Math.min(Math.max(Number(maxPages) || 10, 1), 1000),
        frequency: (frequency as ScanFrequency) || 'weekly',
    });

    return reply.status(201).send(scheduled);
});

server.delete('/api/scheduled-scans/:id', async (request: any, reply) => {
    const auth = await requireSimpleAuth(request, reply);
    if (!auth) return;

    await schedulerService.deleteScheduledScan(request.params.id);
    return reply.send({ success: true });
});

// --- CI/CD Webhook Endpoint (v1 API) ---

async function authenticateApiKey(request: any, reply: any): Promise<{ userId: string; keyId: string } | null> {
    const authHeader = request.headers?.authorization;
    if (!authHeader) {
        reply.status(401).send({ error: 'Authorization header required' });
        return null;
    }

    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : authHeader;
    if (!token.startsWith('px_')) {
        reply.status(401).send({ error: 'Invalid API key format. Expected px_*' });
        return null;
    }

    const keyHash = crypto.createHash('sha256').update(token).digest('hex');
    const keyRecord = await apiKeyRepo.findByHash(keyHash);
    if (!keyRecord) {
        reply.status(401).send({ error: 'Invalid API key' });
        return null;
    }

    const rateCheck = checkApiKeyRateLimit(keyRecord.id, keyRecord.rate_limit);
    if (!rateCheck.allowed) {
        reply.header('Retry-After', Math.ceil(rateCheck.resetMs / 1000));
        reply.header('X-RateLimit-Remaining', '0');
        reply.status(429).send({ error: 'Rate limit exceeded', retryAfter: Math.ceil(rateCheck.resetMs / 1000) });
        return null;
    }

    reply.header('X-RateLimit-Remaining', String(rateCheck.remaining));

    await apiKeyRepo.recordUsage(keyHash);
    return { userId: keyRecord.user_id, keyId: keyRecord.id };
}

interface WebhookScanRequest {
    url: string;
    depth?: DepthPreset | string;
    maxPages?: number;
    callbackUrl?: string;
    buildId?: string;
    failOnRiskAbove?: number;
}

server.post<{ Body: WebhookScanRequest }>('/api/v1/scan', async (request, reply) => {
    const authResult = await authenticateApiKey(request, reply);
    if (!authResult) return;

    const { url, depth, maxPages, callbackUrl, buildId, failOnRiskAbove } = request.body;

    const validation = validateScanUrl(url);
    if (!validation.valid) {
        return reply.status(400).send({ error: validation.error });
    }

    const preset = resolveDepthPreset(depth || 'quick');
    const crawlConfig: CrawlConfig = {
        ...preset,
        maxPages: maxPages ? Math.min(Math.max(Number(maxPages), 1), 1000) : preset.maxPages,
    };

    const scanRecord = await scanRepo.create(validation.normalized!, authResult.userId, undefined, {
        crawlDepth: crawlConfig.maxDepth,
        maxPages: crawlConfig.maxPages,
        crawlFrequency: 'once',
    });

    if (useBullQueue) {
        try {
            const jobId = await crawler.enqueue(validation.normalized!, scanRecord.id, authResult.userId, crawlConfig);
            await scanRepo.setQueueJobId(scanRecord.id, String(jobId));
            scheduleQueueInlineFallback(scanRecord.id, validation.normalized!, String(jobId));

            // Store callback metadata in findings temporarily
            if (callbackUrl) {
                await pool.query(
                    `UPDATE scans SET findings = jsonb_build_object('callbackUrl', $2, 'buildId', $3, 'failOnRiskAbove', $4) WHERE id = $1`,
                    [scanRecord.id, callbackUrl, buildId || null, failOnRiskAbove || null]
                );
            }

            return reply.status(202).send({
                scanId: scanRecord.id,
                status: 'queued',
                estimatedTime: crawlConfig.maxPages > 10 ? crawlConfig.maxPages * 2 : 30,
                buildId: buildId || null,
            });
        } catch {
            // Fall through to inline
        }
    }

    setImmediate(() => {
        processScanInlineWebhook(scanRecord.id, validation.normalized!, crawlConfig, {
            callbackUrl,
            buildId,
            failOnRiskAbove,
            apiKeyHash: crypto.createHash('sha256').update(request.headers?.authorization || '').digest('hex'),
        }).catch((err) => {
            logger.error({ err, scanId: scanRecord.id }, 'Webhook scan failed');
        });
    });

    return reply.status(202).send({
        scanId: scanRecord.id,
        status: 'queued',
        estimatedTime: crawlConfig.maxPages > 10 ? crawlConfig.maxPages * 2 : 30,
        buildId: buildId || null,
    });
});

server.get<{ Params: { id: string } }>('/api/v1/scan/:id', async (request, reply) => {
    const authResult = await authenticateApiKey(request, reply);
    if (!authResult) return;

    const scan = await scanRepo.findById(request.params.id);
    if (!scan) return reply.status(404).send({ error: 'Scan not found' });

    let findings: any = null;
    try {
        findings = typeof scan.findings === 'string' ? JSON.parse(scan.findings) : scan.findings;
    } catch {
        findings = null;
    }

    const failOnRiskAbove = findings?.failOnRiskAbove;
    const buildGate = failOnRiskAbove != null ? {
        passed: (scan.risk_score || 0) <= failOnRiskAbove,
        threshold: failOnRiskAbove,
        score: scan.risk_score || 0,
        message: (scan.risk_score || 0) <= failOnRiskAbove
            ? `Risk score ${scan.risk_score} is within threshold ${failOnRiskAbove}`
            : `Risk score ${scan.risk_score} exceeds threshold ${failOnRiskAbove}. Build should fail.`,
    } : undefined;

    return reply.send({
        id: scan.id,
        status: scan.status,
        riskScore: scan.risk_score,
        riskLevel: findings?.report?.riskLevel || null,
        pagesScanned: scan.pages_visited || 0,
        violations: findings?.report?.violations || [],
        financialBlock: findings?.report?.financialBlock || null,
        buildGate,
        scanDuration: scan.scan_duration,
        createdAt: scan.created_at,
    });
});

async function processScanInlineWebhook(
    scanId: string,
    url: string,
    crawlConfig: CrawlConfig,
    webhookMeta: { callbackUrl?: string; buildId?: string; failOnRiskAbove?: number; apiKeyHash: string }
): Promise<void> {
    const startedAt = Date.now();
    try {
        await scanRepo.updateStatus(scanId, 'processing');
        await crawler.init();
        const scanResult = await crawler.scanUrl(url, crawlConfig);
        const report = await analyzer.analyze(scanResult);
        const scanDuration = Math.round((Date.now() - startedAt) / 1000);

        if (scanResult.pagesVisited) {
            await scanRepo.updatePagesVisited(scanId, scanResult.pagesVisited).catch(() => {});
        }

        await scanRepo.updateStatus(scanId, 'completed', scanResult, report, scanDuration);

        try {
            await pdfService.generateReport(scanId, {
                url: scanResult.url,
                scanDate: new Date().toLocaleDateString(),
                riskLevel: report.riskLevel,
                summary: report.summary,
                violationsCount: report.violations.length,
                violations: report.violations,
                topCookies: [],
                financialBlock: report.financialBlock,
                pagesScanned: scanResult.pagesScanned,
            });
        } catch (pdfError) {
            logger.warn({ err: pdfError, scanId }, 'PDF generation failed in webhook mode');
        }

        // Deliver callback if URL provided
        if (webhookMeta.callbackUrl) {
            const buildGate = webhookMeta.failOnRiskAbove != null ? {
                passed: report.riskScore <= webhookMeta.failOnRiskAbove!,
                threshold: webhookMeta.failOnRiskAbove!,
                score: report.riskScore,
                message: report.riskScore <= webhookMeta.failOnRiskAbove!
                    ? `Risk score ${report.riskScore} is within threshold ${webhookMeta.failOnRiskAbove}`
                    : `Risk score ${report.riskScore} exceeds threshold ${webhookMeta.failOnRiskAbove}. Build should fail.`,
            } : undefined;

            const payload: CallbackPayload = {
                scanId,
                url,
                status: 'completed',
                riskScore: report.riskScore,
                riskLevel: report.riskLevel,
                violations: report.violations,
                pagesScanned: scanResult.pagesVisited,
                financialBlock: report.financialBlock,
                buildGate,
                timestamp: new Date().toISOString(),
            };

            callbackService.deliver(webhookMeta.callbackUrl, payload, webhookMeta.apiKeyHash).catch(err => {
                logger.warn({ err, scanId }, 'Callback delivery failed');
            });
        }
    } catch (error) {
        logger.error({ err: error, scanId }, 'Webhook scan processing failed');
        try {
            await scanRepo.updateStatus(scanId, 'failed');
        } catch {}
    }
}

// Cleanup rate limit buckets every 10 minutes
setInterval(() => cleanupRateLimitBuckets(), 600000);

const start = async () => {
    try {
        // Run Migrations unless explicitly skipped
        if (process.env.SKIP_DB !== 'true') {
            await scanRepo.runMigrations();
            await scanRepo.seedCookieSignatures();
            await apiKeyRepo.runMigrations();
        } else {
            server.log.info('SKIP_DB=true, skipping database migrations');
        }

        // Start scheduler for recurring scans
        await schedulerService.start();

        const port = Number(process.env.PORT || 3001);
        try {
            const counts = await scanQueue.getJobCounts();
            if (counts.active > 0) {
                logger.warn(
                    { queue: scanQueue.name, counts },
                    'Queue has active jobs on startup. If scans stick in QUEUED, run `npm run queue:unstick`.'
                );
            }
        } catch (queueErr) {
            logger.warn({ err: queueErr }, 'Unable to read queue startup counts');
        }

        await server.listen({ port, host: '0.0.0.0' });
        logger.info(`Server listening on http://localhost:${port}`);
    } catch (err) {
        logger.error({ err }, 'FATAL STARTUP ERROR');
        server.log.error(err);
        // Do not exit when SKIP_DB=true to allow smoke test runs
        if (process.env.SKIP_DB === 'true') {
            server.log.warn('Continuing despite startup errors because SKIP_DB=true');
        } else {
            process.exit(1);
        }
    }
};

start();
