import pool from '../db';
import { logger } from '../utils/logger';
import { CookieResearchService, CookieResearchFindings } from '../services/cookieResearch.service';
import { researchQueue, queueForResearch as enqueueCookieResearch } from '../queue/research.queue';

const researcher = new CookieResearchService();

const CONCURRENCY = Number(process.env.RESEARCH_WORKER_CONCURRENCY || 5);
const AUTO_VERIFY_THRESHOLD = Number(process.env.RESEARCH_AUTO_VERIFY_THRESHOLD || 70);

function inferRiskLevel(findings: CookieResearchFindings): 'low' | 'medium' | 'high' | 'critical' {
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

async function addToVerifiedDatabase(findings: CookieResearchFindings): Promise<void> {
    const sourceText = findings.sources
        .slice(0, 8)
        .map((s) => `${s.title} (${s.url})`)
        .join(' | ');

    const description = findings.patterns.length
        ? `Auto-verified from research worker. Pattern hints: ${findings.patterns.map((p) => p.pattern).slice(0, 5).join(', ')}`
        : 'Auto-verified from research worker sources.';

    const riskLevel = inferRiskLevel(findings);

    await pool.query(
        `INSERT INTO cookie_signatures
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
            confidence = GREATEST(cookie_signatures.confidence, EXCLUDED.confidence)`,
        [
            findings.name,
            findings.possibleCompany || 'Unknown',
            findings.possibleCategory || 'Unknown',
            description,
            riskLevel,
            sourceText || null,
            Math.min(100, Math.max(0, Math.round(findings.confidence)))
        ]
    );
}

logger.info({ concurrency: CONCURRENCY, autoVerifyThreshold: AUTO_VERIFY_THRESHOLD }, 'Research worker started');

researchQueue.process(CONCURRENCY, async (job: any) => {
    const cookieName = (job.data?.cookieName || '').trim();
    if (!cookieName) {
        throw new Error('Missing cookieName in research job');
    }

    logger.info({ cookieName, jobId: job.id }, 'Researching cookie');
    const findings = await researcher.researchCookie(cookieName);

    if (findings.confidence > AUTO_VERIFY_THRESHOLD) {
        await addToVerifiedDatabase(findings);
        logger.info({ cookieName, confidence: findings.confidence }, 'Cookie auto-verified');
    } else {
        logger.info({ cookieName, confidence: findings.confidence }, 'Cookie research completed (below auto-verify threshold)');
    }

    return findings;
});

researchQueue.on('completed', (job: any) => {
    logger.info({ jobId: job.id, cookieName: job.data?.cookieName }, 'Research job completed');
});

researchQueue.on('failed', (job: any, err: any) => {
    logger.error({ err, jobId: job?.id, cookieName: job?.data?.cookieName }, 'Research job failed');
});

export async function queueForResearch(cookieName: string): Promise<void> {
    await enqueueCookieResearch(cookieName);
}

process.on('SIGTERM', async () => {
    logger.info('Research worker shutting down');
    await researchQueue.close();
    process.exit(0);
});
