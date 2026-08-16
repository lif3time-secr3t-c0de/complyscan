"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.queueForResearch = queueForResearch;
const db_1 = __importDefault(require("../db"));
const logger_1 = require("../utils/logger");
const cookieResearch_service_1 = require("../services/cookieResearch.service");
const research_queue_1 = require("../queue/research.queue");
const researcher = new cookieResearch_service_1.CookieResearchService();
const CONCURRENCY = Number(process.env.RESEARCH_WORKER_CONCURRENCY || 5);
const AUTO_VERIFY_THRESHOLD = Number(process.env.RESEARCH_AUTO_VERIFY_THRESHOLD || 70);
function inferRiskLevel(findings) {
    const category = (findings.possibleCategory || '').toLowerCase();
    if (findings.confidence >= 90 && (category.includes('advertising') || category.includes('tracking'))) {
        return 'critical';
    }
    if (category.includes('advertising') || category.includes('marketing') || category.includes('tracking')) {
        return 'high';
    }
    if (category.includes('analytics')) {
        return 'medium';
    }
    return 'low';
}
async function addToVerifiedDatabase(findings) {
    const sourceText = findings.sources
        .slice(0, 8)
        .map((s) => `${s.title} (${s.url})`)
        .join(' | ');
    const description = findings.patterns.length
        ? `Auto-verified from research worker. Pattern hints: ${findings.patterns.map((p) => p.pattern).slice(0, 5).join(', ')}`
        : 'Auto-verified from research worker sources.';
    const riskLevel = inferRiskLevel(findings);
    await db_1.default.query(`INSERT INTO cookie_signatures
         (name, company, category, description, risk_level, verification_status, verification_source, first_seen, last_verified, times_seen, confidence)
         VALUES ($1, $2, $3, $4, $5, 'verified', $6, NOW(), NOW(), 1, $7)
         ON CONFLICT (name)
         DO UPDATE SET
            company = COALESCE(EXCLUDED.company, cookie_signatures.company),
            category = COALESCE(EXCLUDED.category, cookie_signatures.category),
            description = COALESCE(EXCLUDED.description, cookie_signatures.description),
            risk_level = COALESCE(EXCLUDED.risk_level, cookie_signatures.risk_level),
            verification_status = 'verified',
            verification_source = COALESCE(NULLIF(EXCLUDED.verification_source, ''), cookie_signatures.verification_source),
            last_verified = NOW(),
            times_seen = cookie_signatures.times_seen + 1,
            confidence = GREATEST(cookie_signatures.confidence, EXCLUDED.confidence)`, [
        findings.name,
        findings.possibleCompany || 'Unknown',
        findings.possibleCategory || 'Unknown',
        description,
        riskLevel,
        sourceText || null,
        Math.min(100, Math.max(0, Math.round(findings.confidence)))
    ]);
}
logger_1.logger.info({ concurrency: CONCURRENCY, autoVerifyThreshold: AUTO_VERIFY_THRESHOLD }, 'Research worker started');
research_queue_1.researchQueue.process(CONCURRENCY, async (job) => {
    const cookieName = (job.data?.cookieName || '').trim();
    if (!cookieName) {
        throw new Error('Missing cookieName in research job');
    }
    logger_1.logger.info({ cookieName, jobId: job.id }, 'Researching cookie');
    const findings = await researcher.researchCookie(cookieName);
    if (findings.confidence > AUTO_VERIFY_THRESHOLD) {
        await addToVerifiedDatabase(findings);
        logger_1.logger.info({ cookieName, confidence: findings.confidence }, 'Cookie auto-verified');
    }
    else {
        logger_1.logger.info({ cookieName, confidence: findings.confidence }, 'Cookie research completed (below auto-verify threshold)');
    }
    return findings;
});
research_queue_1.researchQueue.on('completed', (job) => {
    logger_1.logger.info({ jobId: job.id, cookieName: job.data?.cookieName }, 'Research job completed');
});
research_queue_1.researchQueue.on('failed', (job, err) => {
    logger_1.logger.error({ err, jobId: job?.id, cookieName: job?.data?.cookieName }, 'Research job failed');
});
async function queueForResearch(cookieName) {
    await (0, research_queue_1.queueForResearch)(cookieName);
}
process.on('SIGTERM', async () => {
    logger_1.logger.info('Research worker shutting down');
    await research_queue_1.researchQueue.close();
    process.exit(0);
});
