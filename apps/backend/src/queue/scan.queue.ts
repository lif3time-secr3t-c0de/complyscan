import Queue from 'bull';
import { redisConfig } from './redis.config';
import { CrawlConfig } from '../config/crawl.config';

export interface ScanJobData {
    url: string;
    userId: string | null;
    scanId: string;
    sessionId?: string;
    crawlConfig?: CrawlConfig;
}

const scanJobTimeoutMs = Number(process.env.SCAN_JOB_TIMEOUT_MS || 300000);
const scanJobAttempts = Number(process.env.SCAN_JOB_ATTEMPTS || 2);
const queueLockDurationMs = Number(process.env.QUEUE_LOCK_DURATION_MS || 180000);
const queueStalledIntervalMs = Number(process.env.QUEUE_STALLED_INTERVAL_MS || 30000);
const queueRedisConnectTimeoutMs = Math.max(1000, Number(process.env.REDIS_CONNECT_TIMEOUT_MS || 5000));
const queueRedisRetryDelayMs = Math.max(100, Number(process.env.REDIS_RETRY_DELAY_MS || 500));
const queueRedisMaxReconnectAttempts = Math.max(1, Number(process.env.REDIS_MAX_RECONNECT_ATTEMPTS || 5));

function queueRetryStrategy(attempt: number): number | null {
    if (attempt > queueRedisMaxReconnectAttempts) {
        return null;
    }
    return Math.min(queueRedisRetryDelayMs * attempt, 3000);
}

function buildRedisOptions(redisUrl: string) {
    const parsed = new URL(redisUrl);
    const dbFromPath = parsed.pathname && parsed.pathname.length > 1 ? Number(parsed.pathname.slice(1)) : 0;

    return {
        host: parsed.hostname,
        port: Number(parsed.port || 6379),
        password: parsed.password || undefined,
        db: Number.isFinite(dbFromPath) ? dbFromPath : 0,
        maxRetriesPerRequest: null as any,
        enableReadyCheck: false,
        connectTimeout: queueRedisConnectTimeoutMs,
        retryStrategy: queueRetryStrategy,
        tls: parsed.protocol === 'rediss:' ? {} : undefined
    };
}

const redisOptions = buildRedisOptions(redisConfig.url);

// Initialize the Bull Queue
export const scanQueue = new Queue<ScanJobData>('website_scan', {
    redis: redisOptions as any,
    settings: {
        lockDuration: queueLockDurationMs,
        lockRenewTime: Math.max(5000, Math.floor(queueLockDurationMs / 2)),
        stalledInterval: queueStalledIntervalMs,
        maxStalledCount: 1,
    },
    defaultJobOptions: {
        attempts: scanJobAttempts,
        backoff: {
            type: 'exponential',
            delay: 5000,
        },
        removeOnComplete: true,
        timeout: scanJobTimeoutMs,
    },
});

export const addScanJob = async (data: ScanJobData) => {
    return await scanQueue.add(data);
};

console.log(
    `Scan Queue Initialized (Bull) timeout=${scanJobTimeoutMs}ms attempts=${scanJobAttempts} lock=${queueLockDurationMs}ms stalledInterval=${queueStalledIntervalMs}ms redis=${redisOptions.host}:${redisOptions.port}/${redisOptions.db}`
);
