import pool from '../src/db';
import { CookieResearchService, CookieResearchFindings } from '../src/services/cookieResearch.service';

type QueueRow = {
    id: number;
    cookie_name: string;
};

async function columnExists(tableName: string, columnName: string): Promise<boolean> {
    const result = await pool.query(
        `SELECT 1
         FROM information_schema.columns
         WHERE table_schema = 'public'
           AND table_name = $1
           AND column_name = $2
         LIMIT 1`,
        [tableName, columnName]
    );
    return (result.rowCount || 0) > 0;
}

async function resolveQueueStatusColumn(): Promise<'research_status' | 'status'> {
    if (await columnExists('cookie_research_queue', 'research_status')) return 'research_status';
    if (await columnExists('cookie_research_queue', 'status')) return 'status';
    throw new Error('cookie_research_queue has no status column (expected research_status or status)');
}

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

async function upsertVerifiedCookie(findings: CookieResearchFindings): Promise<void> {
    const verificationSource = findings.sources
        .slice(0, 8)
        .map((source) => `${source.title} (${source.url})`)
        .join(' | ');

    const description = findings.patterns.length
        ? `Auto-verified by processResearchQueue. Pattern hints: ${findings.patterns.map((p) => p.pattern).slice(0, 5).join(', ')}`
        : 'Auto-verified by processResearchQueue from research sources.';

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
            inferRiskLevel(findings),
            verificationSource || null,
            Math.min(100, Math.max(0, Math.round(findings.confidence)))
        ]
    );
}

async function updateQueueItem(
    id: number,
    statusColumn: 'research_status' | 'status',
    nextStatus: 'pending' | 'researching' | 'solved' | 'rejected',
    confidence: number,
    options: { hasUpdatedAt: boolean; hasAutoConfidence: boolean }
): Promise<void> {
    const setParts = [`${statusColumn} = $1`];
    const values: Array<string | number> = [nextStatus];

    if (options.hasAutoConfidence) {
        setParts.push(`auto_confidence = $${values.length + 1}`);
        values.push(confidence);
    }

    if (options.hasUpdatedAt) {
        setParts.push(`updated_at = NOW()`);
    }

    values.push(id);

    await pool.query(
        `UPDATE cookie_research_queue
         SET ${setParts.join(', ')}
         WHERE id = $${values.length}`,
        values
    );
}

async function processPending(): Promise<void> {
    const batchSize = Number(process.env.RESEARCH_PENDING_BATCH || 25);
    const autoVerifyThreshold = Number(process.env.RESEARCH_AUTO_VERIFY_THRESHOLD || 70);
    const statusColumn = await resolveQueueStatusColumn();
    const hasUpdatedAt = await columnExists('cookie_research_queue', 'updated_at');
    const hasAutoConfidence = await columnExists('cookie_research_queue', 'auto_confidence');
    const researcher = new CookieResearchService();

    const pendingRows = await pool.query(
        `SELECT id, cookie_name
         FROM cookie_research_queue
         WHERE ${statusColumn} = 'pending'
         ORDER BY occurrences DESC NULLS LAST, id ASC
         LIMIT $1`,
        [batchSize]
    );

    const rows = pendingRows.rows as QueueRow[];
    if (!rows.length) {
        console.log('No pending cookies in research queue.');
        return;
    }

    let processed = 0;
    let solved = 0;
    let keptPending = 0;
    let failed = 0;

    for (const row of rows) {
        const cookieName = (row.cookie_name || '').trim();
        if (!cookieName) continue;

        try {
            await updateQueueItem(row.id, statusColumn, 'researching', 0, { hasUpdatedAt, hasAutoConfidence });
            const findings = await researcher.researchCookie(cookieName);
            const confidence = Math.min(100, Math.max(0, Math.round(findings.confidence)));

            if (confidence > autoVerifyThreshold) {
                await upsertVerifiedCookie(findings);
                await updateQueueItem(row.id, statusColumn, 'solved', confidence, { hasUpdatedAt, hasAutoConfidence });
                solved += 1;
            } else {
                await updateQueueItem(row.id, statusColumn, 'pending', confidence, { hasUpdatedAt, hasAutoConfidence });
                keptPending += 1;
            }

            processed += 1;
        } catch (error) {
            failed += 1;
            await updateQueueItem(row.id, statusColumn, 'pending', 0, { hasUpdatedAt, hasAutoConfidence }).catch(() => undefined);
            console.error(`Research failed for "${cookieName}":`, error instanceof Error ? error.message : error);
        }
    }

    console.log(`Processed: ${processed}`);
    console.log(`Solved (auto-verified): ${solved}`);
    console.log(`Still pending: ${keptPending}`);
    console.log(`Failures: ${failed}`);
}

processPending()
    .catch((error) => {
        console.error('Failed to process research queue:', error instanceof Error ? error.message : error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await pool.end();
    });
