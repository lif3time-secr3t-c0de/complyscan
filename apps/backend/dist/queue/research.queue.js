"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.researchQueue = void 0;
exports.queueForResearch = queueForResearch;
const bull_1 = __importDefault(require("bull"));
const redis_config_1 = require("./redis.config");
const logger_1 = require("../utils/logger");
exports.researchQueue = new bull_1.default('cookie-research', redis_config_1.redisConfig.url, {
    defaultJobOptions: {
        attempts: 3,
        backoff: {
            type: 'exponential',
            delay: 3000
        },
        removeOnComplete: true,
        timeout: 180000 // 3 minutes
    }
});
async function queueForResearch(cookieName) {
    const normalized = (cookieName || '').trim();
    if (!normalized)
        return;
    await exports.researchQueue.add({
        cookieName: normalized,
        discoveredAt: new Date().toISOString()
    }, {
        jobId: `cookie:${normalized.toLowerCase()}`
    });
}
exports.researchQueue.on('error', (err) => {
    logger_1.logger.error({ err }, 'Research queue error');
});
