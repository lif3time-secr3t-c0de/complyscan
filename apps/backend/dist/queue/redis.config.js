"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkRedisHealth = exports.redisConnection = exports.redisConfig = void 0;
const ioredis_1 = __importDefault(require("ioredis"));
const dotenv_1 = __importDefault(require("dotenv"));
const path_1 = __importDefault(require("path"));
// Prefer app-local .env, then fall back to monorepo root .env
dotenv_1.default.config({ path: path_1.default.resolve(process.cwd(), '.env') });
dotenv_1.default.config({ path: path_1.default.resolve(process.cwd(), '../../.env') });
const REDIS_URL = process.env.REDIS_URL || 'redis://redis:6379';
const redisConnectTimeoutMs = Math.max(1000, Number(process.env.REDIS_CONNECT_TIMEOUT_MS || 5000));
const redisRetryDelayMs = Math.max(100, Number(process.env.REDIS_RETRY_DELAY_MS || 500));
const redisMaxReconnectAttempts = Math.max(1, Number(process.env.REDIS_MAX_RECONNECT_ATTEMPTS || 5));
function retryStrategy(attempt) {
    if (attempt > redisMaxReconnectAttempts) {
        return null;
    }
    return Math.min(redisRetryDelayMs * attempt, 3000);
}
exports.redisConfig = {
    url: REDIS_URL,
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    connectTimeout: redisConnectTimeoutMs,
    retryStrategy,
};
exports.redisConnection = new ioredis_1.default(REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    connectTimeout: redisConnectTimeoutMs,
    retryStrategy,
});
let lastRedisErrorLogAt = 0;
exports.redisConnection.on('error', (err) => {
    const now = Date.now();
    if (now - lastRedisErrorLogAt < 5000)
        return;
    lastRedisErrorLogAt = now;
    console.error('Redis Connection Error:', err);
});
exports.redisConnection.on('connect', () => {
    console.log('Successfully connected to Redis');
});
const checkRedisHealth = async () => {
    try {
        await exports.redisConnection.ping();
        return true;
    }
    catch (e) {
        return false;
    }
};
exports.checkRedisHealth = checkRedisHealth;
