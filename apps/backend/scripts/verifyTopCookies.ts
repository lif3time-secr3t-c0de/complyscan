import pool from '../src/db';
import { COMPLETE_COOKIE_DATABASE, CookieSignature } from '../src/intelligence/cookie_database_COMPLETE';
import { REAL_COOKIE_DATABASE } from '../src/intelligence/real_cookie_database';

type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

type CandidateRow = {
    name: string;
    times_seen: number | null;
};

type PatternRow = {
    pattern: string;
    company: string | null;
    category: string | null;
    description: string | null;
    confidence: number | null;
};

type Classification = {
    company: string;
    category: string;
    description: string;
    riskLevel: RiskLevel;
    confidence: number;
    source: string;
};

const TARGET = Math.max(1, Number(process.env.VERIFY_TARGET || 500));
const MIN_CONFIDENCE = Math.max(0, Math.min(100, Number(process.env.VERIFY_MIN_CONFIDENCE || 55)));

const completeLookup = new Map<string, CookieSignature>();
for (const [name, signature] of Object.entries(COMPLETE_COOKIE_DATABASE)) {
    completeLookup.set(name.toLowerCase(), signature);
}

function escapeRegex(input: string): string {
    return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeCategory(input: string | null | undefined): string {
    const lower = (input || '').trim().toLowerCase();
    if (!lower) return 'unknown';
    if (lower.includes('advertising') || lower.includes('marketing') || lower.includes('ad')) return 'advertising';
    if (lower.includes('analytic') || lower.includes('stat')) return 'analytics';
    if (lower.includes('security') || lower.includes('fraud') || lower.includes('waf')) return 'security';
    if (lower.includes('necessary') || lower.includes('essential')) return 'necessary';
    if (lower.includes('functional') || lower.includes('preference')) return 'functional';
    return lower;
}

function inferRiskFromCategory(category: string): RiskLevel {
    const c = normalizeCategory(category);
    if (c === 'advertising') return 'high';
    if (c === 'analytics') return 'medium';
    if (c === 'security' || c === 'necessary') return 'low';
    return 'low';
}

const realRules = REAL_COOKIE_DATABASE
    .filter((entry) => !!entry.name)
    .map((entry) => {
        const pattern = String(entry.name || '').trim();
        const regex = new RegExp(`^${escapeRegex(pattern).replace(/\\\*/g, '.*')}$`, 'i');
        return {
            regex,
            hasWildcard: pattern.includes('*'),
            company: entry.company || 'Unknown',
            category: normalizeCategory(entry.category || 'unknown'),
            riskLevel: (entry.riskLevel || inferRiskFromCategory(entry.category || 'unknown')) as RiskLevel,
            description: entry.purpose || 'Auto-verified from real cookie database',
            source: `real_cookie_database:${pattern}`
        };
    });

async function loadPatternRows(): Promise<PatternRow[]> {
    const result = await pool.query(
        `SELECT pattern, company, category, description, confidence
         FROM cookie_patterns
         ORDER BY confidence DESC NULLS LAST, pattern ASC`
    );
    return result.rows as PatternRow[];
}

function classifyFromComplete(cookieName: string): Classification | null {
    const match = completeLookup.get(cookieName.toLowerCase());
    if (!match) return null;

    return {
        company: match.company || 'Unknown',
        category: normalizeCategory(match.category),
        description: match.purpose || 'Auto-verified from complete cookie database',
        riskLevel: (match.risk_level || inferRiskFromCategory(match.category)) as RiskLevel,
        confidence: 96,
        source: 'complete_cookie_database'
    };
}

function classifyFromReal(cookieName: string): Classification | null {
    for (const rule of realRules) {
        if (!rule.regex.test(cookieName)) continue;
        return {
            company: rule.company,
            category: rule.category,
            description: rule.description,
            riskLevel: rule.riskLevel,
            confidence: rule.hasWildcard ? 88 : 92,
            source: rule.source
        };
    }
    return null;
}

function classifyFromPattern(cookieName: string, patterns: PatternRow[]): Classification | null {
    for (const row of patterns) {
        try {
            const regex = new RegExp(row.pattern, 'i');
            if (!regex.test(cookieName)) continue;
            const category = normalizeCategory(row.category);
            return {
                company: row.company || 'Unknown',
                category,
                description: row.description || `Auto-verified from cookie pattern ${row.pattern}`,
                riskLevel: inferRiskFromCategory(category),
                confidence: Math.max(72, Math.min(95, Number(row.confidence || 72))),
                source: `cookie_pattern:${row.pattern}`
            };
        } catch {
            // skip invalid pattern rows
        }
    }
    return null;
}

type HeuristicRule = {
    id: string;
    test: (name: string) => boolean;
    company: string;
    category: string;
    riskLevel: RiskLevel;
    confidence: number;
    description: string;
};

const HEURISTIC_RULES: HeuristicRule[] = [
    {
        id: 'google',
        test: (name) => /^(_ga|_gid|_gat|_gcl|_gac|nid|aec|1p_jar|socs|consent)/i.test(name),
        company: 'Google',
        category: 'analytics',
        riskLevel: 'medium',
        confidence: 84,
        description: 'Auto-verified from Google naming heuristics'
    },
    {
        id: 'meta',
        test: (name) => /^(_fb|fr$|datr$|sb$|xs$|c_user$)/i.test(name),
        company: 'Meta',
        category: 'advertising',
        riskLevel: 'high',
        confidence: 84,
        description: 'Auto-verified from Meta/Facebook naming heuristics'
    },
    {
        id: 'cloudflare',
        test: (name) => /^(__cf|_cfuvid|cf_)/i.test(name),
        company: 'Cloudflare',
        category: 'security',
        riskLevel: 'low',
        confidence: 82,
        description: 'Auto-verified from Cloudflare naming heuristics'
    },
    {
        id: 'hotjar',
        test: (name) => /^_hj/i.test(name),
        company: 'Hotjar',
        category: 'analytics',
        riskLevel: 'medium',
        confidence: 82,
        description: 'Auto-verified from Hotjar naming heuristics'
    },
    {
        id: 'microsoft',
        test: (name) => /^(_cl|_uet|muid|msfpc|ai_)/i.test(name),
        company: 'Microsoft',
        category: 'analytics',
        riskLevel: 'medium',
        confidence: 80,
        description: 'Auto-verified from Microsoft naming heuristics'
    },
    {
        id: 'stripe',
        test: (name) => /^__stripe_/i.test(name),
        company: 'Stripe',
        category: 'security',
        riskLevel: 'low',
        confidence: 82,
        description: 'Auto-verified from Stripe naming heuristics'
    },
    {
        id: 'session-security',
        test: (name) => /(session|auth|token|csrf|xsrf|__secure-|__host-)/i.test(name),
        company: 'Unknown',
        category: 'necessary',
        riskLevel: 'low',
        confidence: 66,
        description: 'Auto-verified as session/security cookie by naming heuristics'
    },
    {
        id: 'consent',
        test: (name) => /(consent|cookie_notice|cookiebanner|privacy)/i.test(name),
        company: 'Unknown',
        category: 'functional',
        riskLevel: 'low',
        confidence: 62,
        description: 'Auto-verified as consent management cookie by naming heuristics'
    },
    {
        id: 'generic-prefix',
        test: (name) => /^[_a-z][a-z0-9_\-]{2,}$/i.test(name),
        company: 'Unknown',
        category: 'functional',
        riskLevel: 'low',
        confidence: 55,
        description: 'Auto-verified with low confidence from generic cookie naming heuristics'
    }
];

function classifyFromHeuristic(cookieName: string, timesSeen: number): Classification | null {
    for (const rule of HEURISTIC_RULES) {
        if (!rule.test(cookieName)) continue;
        // Keep very weak generic rule for frequently seen cookies only.
        if (rule.id === 'generic-prefix' && timesSeen < 2) continue;

        return {
            company: rule.company,
            category: rule.category,
            description: rule.description,
            riskLevel: rule.riskLevel,
            confidence: rule.confidence,
            source: `heuristic:${rule.id}`
        };
    }
    return null;
}

function chooseBestClassifications(classifications: Array<Classification | null>): Classification | null {
    const valid = classifications.filter((item): item is Classification => !!item);
    if (!valid.length) return null;
    valid.sort((a, b) => b.confidence - a.confidence);
    return valid[0];
}

async function run(): Promise<void> {
    const patterns = await loadPatternRows();

    const candidatesResult = await pool.query(
        `SELECT name, times_seen
         FROM cookie_signatures
         WHERE COALESCE(verification_status, 'unverified') <> 'verified'
         ORDER BY COALESCE(times_seen, 0) DESC, name ASC`
    );

    const candidates = candidatesResult.rows as CandidateRow[];
    if (!candidates.length) {
        console.log('No unverified cookies found.');
        return;
    }

    const updates: Array<{
        name: string;
        company: string;
        category: string;
        description: string;
        riskLevel: RiskLevel;
        confidence: number;
        source: string;
    }> = [];

    for (const row of candidates) {
        if (updates.length >= TARGET) break;
        const name = (row.name || '').trim();
        if (!name) continue;

        const timesSeen = Number(row.times_seen || 0);
        const chosen = chooseBestClassifications([
            classifyFromComplete(name),
            classifyFromReal(name),
            classifyFromPattern(name, patterns),
            classifyFromHeuristic(name, timesSeen)
        ]);

        if (!chosen) continue;
        if (chosen.confidence < MIN_CONFIDENCE) continue;

        updates.push({
            name,
            company: chosen.company || 'Unknown',
            category: normalizeCategory(chosen.category),
            description: chosen.description,
            riskLevel: chosen.riskLevel,
            confidence: chosen.confidence,
            source: chosen.source
        });
    }

    if (!updates.length) {
        console.log('No cookies matched verification rules.');
        return;
    }

    await pool.query('BEGIN');
    try {
        for (const item of updates) {
            await pool.query(
                `UPDATE cookie_signatures
                 SET company = $2,
                     category = $3,
                     description = COALESCE(description, $4),
                     risk_level = $5,
                     verification_status = 'verified',
                     verification_source = $6,
                     last_verified = NOW(),
                     confidence = GREATEST(COALESCE(confidence, 0), $7)
                 WHERE name = $1`,
                [
                    item.name,
                    item.company,
                    item.category,
                    item.description,
                    item.riskLevel,
                    item.source,
                    item.confidence
                ]
            );
        }
        await pool.query('COMMIT');
    } catch (error) {
        await pool.query('ROLLBACK');
        throw error;
    }

    const totals = await pool.query(
        `SELECT
            COUNT(*) FILTER (WHERE verification_status = 'verified')::int AS verified,
            COUNT(*) FILTER (WHERE verification_status <> 'verified' OR verification_status IS NULL)::int AS unverified
         FROM cookie_signatures`
    );
    const sourceSummary = new Map<string, number>();
    for (const row of updates) {
        sourceSummary.set(row.source, (sourceSummary.get(row.source) || 0) + 1);
    }

    console.log('\nAUTO VERIFICATION RUN');
    console.log('=====================');
    console.log(`Target              : ${TARGET}`);
    console.log(`Applied             : ${updates.length}`);
    console.log(`Min confidence      : ${MIN_CONFIDENCE}`);
    console.log(`Verified total      : ${Number(totals.rows[0]?.verified || 0)}`);
    console.log(`Unverified remaining: ${Number(totals.rows[0]?.unverified || 0)}`);
    console.log('Top sources:');
    Array.from(sourceSummary.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .forEach(([source, count]) => {
            console.log(`  ${source}: ${count}`);
        });
    console.log('=====================\n');
}

run()
    .catch((error) => {
        console.error('Failed to auto-verify cookies:', error instanceof Error ? error.message : error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await pool.end();
    });
