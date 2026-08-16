import Redis from 'ioredis';
import dotenv from 'dotenv';
import path from 'path';

// Prefer app-local .env, then fall back to monorepo root .env
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

const REDIS_URL = process.env.REDIS_URL || 'redis://redis:6379';
const redisConnectTimeoutMs = Math.max(1000, Number(process.env.REDIS_CONNECT_TIMEOUT_MS || 5000));
const redisRetryDelayMs = Math.max(100, Number(process.env.REDIS_RETRY_DELAY_MS || 500));
const redisMaxReconnectAttempts = Math.max(1, Number(process.env.REDIS_MAX_RECONNECT_ATTEMPTS || 5));

function retryStrategy(attempt: number): number | null {
    if (attempt > redisMaxReconnectAttempts) {
        return null;
    }
    return Math.min(redisRetryDelayMs * attempt, 3000);
}

export const redisConfig = {
    url: REDIS_URL,
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    connectTimeout: redisConnectTimeoutMs,
    retryStrategy,
};

export const redisConnection = new Redis(REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    connectTimeout: redisConnectTimeoutMs,
    retryStrategy,
});

let lastRedisErrorLogAt = 0;
redisConnection.on('error', (err) => {
    const now = Date.now();
    if (now - lastRedisErrorLogAt < 5000) return;
    lastRedisErrorLogAt = now;
    console.error('Redis Connection Error:', err);
});

redisConnection.on('connect', () => {
    console.log('Successfully connected to Redis');
});

export const checkRedisHealth = async () => {
    try {
        await redisConnection.ping();
        return true;
    } catch (e) {
        return false;
    }
};
