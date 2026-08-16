import { logger } from '../utils/logger';

interface RateLimitBucket {
    count: number;
    windowStart: number;
}

const buckets = new Map<string, RateLimitBucket>();

/**
 * Sliding-window rate limiter per API key.
 * Returns { allowed, remaining, resetMs }.
 */
export function checkApiKeyRateLimit(
    keyId: string,
    maxRequests: number,
    windowMs: number = 3600000 // 1 hour default
): { allowed: boolean; remaining: number; resetMs: number } {
    const now = Date.now();
    const bucket = buckets.get(keyId);

    if (!bucket || now - bucket.windowStart > windowMs) {
        buckets.set(keyId, { count: 1, windowStart: now });
        return { allowed: true, remaining: maxRequests - 1, resetMs: windowMs };
    }

    bucket.count += 1;
    const remaining = Math.max(0, maxRequests - bucket.count);
    const resetMs = windowMs - (now - bucket.windowStart);

    if (bucket.count > maxRequests) {
        logger.warn({ keyId, count: bucket.count, limit: maxRequests }, 'Rate limit exceeded');
        return { allowed: false, remaining: 0, resetMs };
    }

    return { allowed: true, remaining, resetMs };
}

/**
 * Cleanup old buckets periodically (call from a setInterval).
 */
export function cleanupRateLimitBuckets(windowMs: number = 3600000): void {
    const now = Date.now();
    for (const [keyId, bucket] of buckets.entries()) {
        if (now - bucket.windowStart > windowMs * 2) {
            buckets.delete(keyId);
        }
    }
}
