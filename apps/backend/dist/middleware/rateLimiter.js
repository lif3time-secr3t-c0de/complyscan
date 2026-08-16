"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkApiKeyRateLimit = checkApiKeyRateLimit;
exports.cleanupRateLimitBuckets = cleanupRateLimitBuckets;
const logger_1 = require("../utils/logger");
const buckets = new Map();
/**
 * Sliding-window rate limiter per API key.
 * Returns { allowed, remaining, resetMs }.
 */
function checkApiKeyRateLimit(keyId, maxRequests, windowMs = 3600000 // 1 hour default
) {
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
        logger_1.logger.warn({ keyId, count: bucket.count, limit: maxRequests }, 'Rate limit exceeded');
        return { allowed: false, remaining: 0, resetMs };
    }
    return { allowed: true, remaining, resetMs };
}
/**
 * Cleanup old buckets periodically (call from a setInterval).
 */
function cleanupRateLimitBuckets(windowMs = 3600000) {
    const now = Date.now();
    for (const [keyId, bucket] of buckets.entries()) {
        if (now - bucket.windowStart > windowMs * 2) {
            buckets.delete(keyId);
        }
    }
}
