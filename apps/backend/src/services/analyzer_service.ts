import { ScanResult } from './crawler_service';
import Fuse from 'fuse.js';
import leven from 'leven';
import pool from '../db';
import { BusinessContextAnalyzer } from '../intelligence/business_context';
import { estimateFinancialBlock, FinancialBlock } from '../intelligence/remediation_estimator';
import RealPatternMatcher from '../intelligence/real_pattern_matcher';
import { REAL_COOKIE_DATABASE } from '../intelligence/real_cookie_database';
import { logger } from '../utils/logger';
import { queueForResearch as enqueueCookieResearch } from '../queue/research.queue';

export interface Violation {
    type: string;
    description: string;
    severity: 'critical' | 'high' | 'medium' | 'low';
    evidence: string;
    jurisdiction?: string;
}

export interface ComplianceReport {
    riskScore: number;
    riskLevel: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    violations: Violation[];
    summary: string;
    financialRiskEstimate: string;
    businessContext?: any;
    cookieIntelligence?: any;
    financialBlock?: FinancialBlock;
}

type CookieSignatureRow = {
    id?: number;
    name: string;
    company?: string | null;
    category?: string | null;
    description?: string | null;
    gdpr_articles?: string[] | null;
    ccpa_relevant?: boolean | null;
    risk_level?: string | null;
    pattern?: string | null;
    verification_status?: string | null;
    verification_source?: string | null;
    first_seen?: string | null;
    last_verified?: string | null;
    times_seen?: number | null;
    confidence?: number | null;
};

type CookiePatternRow = {
    id?: number;
    pattern: string;
    company?: string | null;
    category?: string | null;
    description?: string | null;
    examples?: string[] | null;
    confidence?: number | null;
};

type IdentifiedCookie = {
    name: string;
    company: string;
    category: string;
    confidence: number; // 0..100
    method: 'exact_match' | 'pattern_match' | 'fuzzy_match' | 'legacy_pattern_match' | 'unknown';
    matchedTo?: string;
    message?: string;
    risk_level?: string;
    description?: string | null;
};

export class AnalyzerService {
    private cookieCache: Map<string, CookieSignatureRow>;
    private fuse: Fuse<CookieSignatureRow> | null;
    private readonly contextAnalyzer: BusinessContextAnalyzer;
    private readonly legacyPatternMatcher: RealPatternMatcher;
    private cacheLoadPromise: Promise<void>;

    constructor() {
        this.cookieCache = new Map();
        this.fuse = null;
        this.contextAnalyzer = new BusinessContextAnalyzer();
        this.legacyPatternMatcher = new RealPatternMatcher(REAL_COOKIE_DATABASE);
        this.cacheLoadPromise = this.loadCache();
    }

    // Load verified cookies into memory
    async loadCache(): Promise<void> {
        try {
            let result = await pool.query(
                `SELECT * FROM cookie_signatures 
                 WHERE verification_status = 'verified'`
            );

            // Fallback: if nothing is verified yet, use all known signatures
            if (!result.rows.length) {
                result = await pool.query(`SELECT * FROM cookie_signatures`);
            }

            this.cookieCache.clear();
            for (const cookie of result.rows as CookieSignatureRow[]) {
                if (!cookie?.name) continue;
                this.cookieCache.set(cookie.name.toLowerCase(), cookie);
            }

            this.fuse = new Fuse(result.rows as CookieSignatureRow[], {
                keys: ['name'],
                threshold: 0.3,
                includeScore: true
            });

            logger.info({ count: this.cookieCache.size }, 'Loaded verified cookies into analyzer cache');
        } catch (error) {
            logger.warn({ err: error }, 'Failed to load cookie signature cache');
            this.cookieCache.clear();
            this.fuse = new Fuse([], { keys: ['name'], threshold: 0.3, includeScore: true });
        }
    }

    private async ensureCache(): Promise<void> {
        await this.cacheLoadPromise;
    }

    async analyze(scanResult: ScanResult): Promise<ComplianceReport> {
        await this.ensureCache();

        const violations: Violation[] = [];
        let riskScore = 0;

        // STEP 1: Analyze Business Context
        const businessContext = this.contextAnalyzer.analyzeRisk(scanResult.url);

        // STEP 2: Identify cookies using DB + pattern + fuzzy logic
        const identifications = await Promise.all(
            scanResult.cookies.map((cookie) => this.identifyCookie(cookie.name))
        );
        const identified = identifications.filter((i) => i.confidence > 0);
        const unknownCookies = identifications.filter((i) => i.confidence <= 0);

        // STEP 3: Identify violations

        // High-risk cookies (advertising/marketing) — technical observation, not a legal conclusion
        const highRiskCookies = identified.filter((c) => {
            const risk = this.normalizeRiskLevel(c.risk_level, c.category);
            return risk === 'high' || risk === 'critical';
        });
        if (highRiskCookies.length > 0) {
            riskScore += 50;
            violations.push({
                type: 'AD_TRACKING_COOKIES_DETECTED',
                description: `Detected ${highRiskCookies.length} cookies matching known advertising/tracking cookie signatures. These cookies are commonly associated with behavioral advertising and cross-site tracking. Whether they require consent depends on jurisdiction, purpose, and whether a consent management platform is in use.`,
                severity: 'high',
                evidence: highRiskCookies.map((c) => `${c.name} (${c.company})`).join(', '),
            });
        }

        // Medium-risk cookies — technical observation
        const mediumRiskCookies = identified.filter((c) => this.normalizeRiskLevel(c.risk_level, c.category) === 'medium');
        if (mediumRiskCookies.length > 0) {
            riskScore += 30;
            violations.push({
                type: 'ANALYTICS_COOKIES_DETECTED',
                description: `Detected ${mediumRiskCookies.length} cookies matching known analytics/measurement cookie signatures. These cookies collect usage data. Whether they require consent depends on jurisdiction, whether data is aggregated or individualized, and the applicable legal framework.`,
                severity: 'medium',
                evidence: mediumRiskCookies.map((c) => `${c.name} (${c.company})`).join(', '),
            });
        }

        // Third-party tracking scripts — technical observation
        const trackingScripts = scanResult.scripts.filter((s) => s.tracker);
        if (trackingScripts.length > 0) {
            riskScore += 30;
            violations.push({
                type: 'THIRD_PARTY_SCRIPTS_DETECTED',
                description: `Detected ${trackingScripts.length} third-party scripts loading on this page. These scripts may set cookies, collect user data, or perform tracking. Whether this constitutes a compliance issue depends on what data is collected, where it is sent, and the applicable legal framework.`,
                severity: 'medium',
                evidence: trackingScripts.map((s) => s.tracker?.name || s.url).join(', ')
            });
        }

        // NOTE: Unknown cookies are NOT a violation — the scanner just can't identify them.
        // NOTE: High-risk industry is context, NOT a violation.

        riskScore = Math.min(riskScore, 100);

        let riskLevel: ComplianceReport['riskLevel'] = 'LOW';
        if (riskScore >= 80) riskLevel = 'CRITICAL';
        else if (riskScore >= 50) riskLevel = 'HIGH';
        else if (riskScore >= 20) riskLevel = 'MEDIUM';

        // Compute before/after financial block
        const financialBlock = estimateFinancialBlock(scanResult, violations);

        const totalCookies = scanResult.cookies.length;
        const identifiedCount = identified.length;
        const avgConfidence = identified.length > 0
            ? (identified.reduce((sum, i) => sum + i.confidence, 0) / identified.length).toFixed(1)
            : '0.0';
        const coveragePct = totalCookies > 0 ? Math.round((identifiedCount / totalCookies) * 100) : 0;

        const complianceIssues = violations.length;
        const unknownCount = unknownCookies.length;

        return {
            riskScore,
            riskLevel,
            violations,
            summary: `Detected ${riskLevel} compliance risk. ${identifiedCount} cookies identified with ${avgConfidence}% average confidence using DB+pattern+fuzzy matching. ${complianceIssues} compliance pattern(s) found.${unknownCount > 0 ? ` ${unknownCount} cookies could not be identified (not necessarily a violation).` : ''}`,
            financialRiskEstimate: `${violations.length} compliance pattern(s) detected. See regulatory context below.`,
            businessContext,
            cookieIntelligence: {
                totalCookies,
                identified: identifiedCount,
                confidence: `${avgConfidence}%`,
                unknown: unknownCookies.length,
                highRisk: highRiskCookies.length,
                mediumRisk: mediumRiskCookies.length,
                matchMethod: 'Database signatures + regex patterns + fuzzy matching',
                databaseCoverage: `${coveragePct}%`,
                identifications: identified.slice(0, 5).map((i) => ({
                    name: i.name,
                    company: i.company,
                    confidence: `${Math.round(i.confidence)}%`,
                    method: i.method
                }))
            },
            financialBlock,
        };
    }

    async identifyCookie(cookieName: string): Promise<IdentifiedCookie> {
        const normalized = (cookieName || '').trim();
        const cacheKey = normalized.toLowerCase();

        // 1. Check exact match in cache (fastest)
        if (this.cookieCache.has(cacheKey)) {
            const row = this.cookieCache.get(cacheKey)!;
            return {
                name: row.name,
                company: row.company || 'Unknown',
                category: row.category || 'Unknown',
                risk_level: row.risk_level || undefined,
                description: row.description || null,
                confidence: 100,
                method: 'exact_match'
            };
        }

        // 2. Check patterns from database
        const patternMatch = await this.checkPatterns(normalized);
        if (patternMatch) {
            return {
                name: normalized,
                company: patternMatch.company || 'Unknown',
                category: patternMatch.category || 'Unknown',
                description: patternMatch.description || null,
                confidence: Number(patternMatch.confidence || 70),
                method: 'pattern_match'
            };
        }

        // 3. Fuzzy match
        if (this.fuse) {
            const fuzzyResults = this.fuse.search(normalized);
            if (fuzzyResults.length > 0 && (fuzzyResults[0].score ?? 1) < 0.4) {
                const match = fuzzyResults[0].item;
                const distance = leven(normalized.toLowerCase(), String(match.name).toLowerCase());
                const similarity = 1 - (distance / Math.max(normalized.length, String(match.name).length, 1));

                return {
                    name: normalized,
                    company: match.company || 'Unknown',
                    category: match.category || 'Unknown',
                    risk_level: match.risk_level || undefined,
                    description: match.description || null,
                    confidence: Math.max(0, Math.min(100, Math.round(similarity * 100))),
                    method: 'fuzzy_match',
                    matchedTo: match.name
                };
            }
        }

        // 4. Legacy fallback from bundled pattern matcher
        const legacy = this.legacyPatternMatcher.identifyCookie(normalized);
        if (legacy.confidence > 0) {
            return {
                name: normalized,
                company: legacy.company || 'Unknown',
                category: legacy.category || 'Unknown',
                confidence: Math.round(legacy.confidence * 100),
                method: 'legacy_pattern_match'
            };
        }

        // 5. Unknown - queue for research
        await this.queueForResearch(normalized);

        return {
            name: normalized,
            company: 'Unknown',
            category: 'Unknown',
            confidence: 0,
            method: 'unknown',
            message: 'This cookie needs manual research'
        };
    }

    private async checkPatterns(cookieName: string): Promise<CookiePatternRow | null> {
        try {
            const result = await pool.query(
                `SELECT * FROM cookie_patterns 
                 WHERE $1 ~* pattern
                 ORDER BY confidence DESC NULLS LAST, id ASC
                 LIMIT 1`,
                [cookieName]
            );

            if (result.rows.length > 0) {
                return result.rows[0];
            }
        } catch (error) {
            logger.warn({ err: error, cookieName }, 'Pattern lookup query failed');
        }
        return null;
    }

    private async queueForResearch(cookieName: string): Promise<void> {
        try {
            const update = await pool.query(
                `UPDATE cookie_research_queue
                 SET occurrences = occurrences + 1,
                     last_seen = NOW(),
                     updated_at = NOW()
                 WHERE cookie_name = $1 AND domain_pattern = 'unknown'
                 RETURNING id`,
                [cookieName]
            );

            if (update.rowCount && update.rowCount > 0) return;

            await pool.query(
                `INSERT INTO cookie_research_queue
                 (cookie_name, domain_pattern, first_seen, last_seen, occurrences, research_status, auto_confidence, research_notes)
                 VALUES ($1, 'unknown', NOW(), NOW(), 1, 'pending', 0, '{}'::jsonb)`,
                [cookieName]
            );

            await enqueueCookieResearch(cookieName);
        } catch (error) {
            logger.warn({ err: error, cookieName }, 'Failed to queue cookie for research');
        }
    }

    private normalizeRiskLevel(riskLevel?: string, category?: string): 'low' | 'medium' | 'high' | 'critical' {
        const risk = (riskLevel || '').toLowerCase();
        if (risk === 'critical') return 'critical';
        if (risk === 'high') return 'high';
        if (risk === 'medium') return 'medium';
        if (risk === 'low') return 'low';

        // Category-based fallback when risk is missing
        const cat = (category || '').toLowerCase();
        if (cat.includes('advertising') || cat.includes('marketing')) return 'high';
        if (cat.includes('analytics')) return 'medium';
        if (cat.includes('necessary') || cat.includes('functional')) return 'low';
        return 'low';
    }
}
