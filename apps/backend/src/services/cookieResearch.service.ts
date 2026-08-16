import axios from 'axios';
import * as cheerio from 'cheerio';
import pool from '../db';
import { logger } from '../utils/logger';

type ResearchSource = {
    title: string;
    url: string;
    snippet?: string;
    sourceType: 'search' | 'adblock' | 'public_db';
};

type PatternMatch = {
    id?: number;
    pattern: string;
    company?: string | null;
    category?: string | null;
    description?: string | null;
    confidence?: number | null;
};

export type CookieResearchFindings = {
    name: string;
    possibleCompany: string | null;
    possibleCategory: string | null;
    confidence: number;
    sources: ResearchSource[];
    patterns: PatternMatch[];
};

type SerpApiOrganicResult = {
    title?: string;
    link?: string;
    snippet?: string;
};

type SerpApiResponse = {
    organic_results?: SerpApiOrganicResult[];
};

function escapeRegExp(input: string): string {
    return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export class CookieResearchService {
    private readonly searchTimeoutMs = Number(process.env.COOKIE_RESEARCH_TIMEOUT_MS || 12000);
    private readonly userAgent =
        process.env.COOKIE_RESEARCH_USER_AGENT ||
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

    // Auto-research unknown cookies
    async researchCookie(cookieName: string): Promise<CookieResearchFindings> {
        const normalizedName = (cookieName || '').trim();
        if (!normalizedName) {
            throw new Error('Cookie name is required for research');
        }

        logger.info({ cookieName: normalizedName }, 'Starting cookie research');

        const findings: CookieResearchFindings = {
            name: normalizedName,
            possibleCompany: null,
            possibleCategory: null,
            confidence: 0,
            sources: [],
            patterns: []
        };

        // Method 1: Search engine results (SerpAPI if key is configured, fallback to DuckDuckGo HTML endpoint)
        const searchResults = await this.searchGoogle(normalizedName);
        if (searchResults.length > 0) {
            findings.sources.push(...searchResults);
            findings.confidence += 25;
        }

        // Method 2: Check against known patterns
        const patterns = await this.checkPatterns(normalizedName);
        if (patterns.length > 0) {
            findings.patterns.push(...patterns);
            findings.possibleCompany = patterns[0].company || null;
            findings.possibleCategory = patterns[0].category || this.inferCategoryFromName(normalizedName);
            findings.confidence += 30;
        } else {
            findings.possibleCategory = this.inferCategoryFromName(normalizedName);
        }

        // Method 3: Check in ad blocker lists
        const inBlockerLists = await this.checkAdBlockerLists(normalizedName);
        if (inBlockerLists) {
            findings.sources.push({
                title: 'EasyPrivacy match',
                url: 'https://easylist.to/',
                snippet: `Cookie "${normalizedName}" matched in ad/tracker block lists`,
                sourceType: 'adblock'
            });
            findings.confidence += 20;
        }

        // Method 4: Check in public cookie databases
        const inPublicDB = await this.checkPublicDatabases(normalizedName);
        if (inPublicDB) {
            findings.sources.push({
                title: 'Public cookie database match',
                url: 'https://cookiepedia.co.uk/',
                snippet: `Cookie "${normalizedName}" appears in public cookie datasets`,
                sourceType: 'public_db'
            });
            findings.confidence += 25;
        }

        findings.confidence = Math.min(findings.confidence, 100);

        await this.saveResearch(findings);

        logger.info(
            {
                cookieName: normalizedName,
                confidence: findings.confidence,
                sourceCount: findings.sources.length,
                patternCount: findings.patterns.length
            },
            'Cookie research complete'
        );

        return findings;
    }

    // Search Google programmatically (SerpAPI if key present; fallback to DuckDuckGo HTML results)
    private async searchGoogle(query: string): Promise<ResearchSource[]> {
        const q = `${query} cookie`;
        const serpApiKey = process.env.SERPAPI_KEY;

        if (serpApiKey) {
            try {
                const resp = await axios.get<SerpApiResponse>('https://serpapi.com/search.json', {
                    params: {
                        engine: 'google',
                        q,
                        api_key: serpApiKey
                    },
                    timeout: this.searchTimeoutMs
                });

                const organic = Array.isArray(resp.data?.organic_results) ? resp.data.organic_results : [];
                return organic.slice(0, 5).map((result: any) => ({
                    title: String(result.title || 'Search result'),
                    url: String(result.link || ''),
                    snippet: result.snippet ? String(result.snippet) : undefined,
                    sourceType: 'search' as const
                })).filter((row: ResearchSource) => !!row.url);
            } catch (error) {
                logger.warn({ err: error, query }, 'SerpAPI lookup failed, falling back to HTML search');
            }
        }

        // Fallback with no API key
        try {
            const resp = await axios.get('https://duckduckgo.com/html/', {
                params: { q },
                timeout: this.searchTimeoutMs,
                headers: { 'User-Agent': this.userAgent }
            });

            const html = String(resp.data || '');
            const $ = cheerio.load(html);
            const rows: ResearchSource[] = [];

            $('.result').slice(0, 5).each((_, el) => {
                const anchor = $(el).find('.result__a').first();
                const snippetEl = $(el).find('.result__snippet').first();
                const title = anchor.text().trim();
                const url = (anchor.attr('href') || '').trim();
                const snippet = snippetEl.text().trim();

                if (title && url) {
                    rows.push({
                        title,
                        url,
                        snippet: snippet || undefined,
                        sourceType: 'search'
                    });
                }
            });

            return rows;
        } catch (error) {
            logger.warn({ err: error, query }, 'Fallback HTML search failed');
            return [];
        }
    }

    // Check against known regex patterns
    private async checkPatterns(cookieName: string): Promise<PatternMatch[]> {
        try {
            const result = await pool.query(
                `SELECT id, pattern, company, category, description, confidence
                 FROM cookie_patterns
                 WHERE $1 ~* pattern
                 ORDER BY confidence DESC NULLS LAST, id ASC`,
                [cookieName]
            );
            return result.rows || [];
        } catch (error) {
            logger.warn({ err: error, cookieName }, 'Pattern lookup failed');
            return [];
        }
    }

    // Check EasyList / EasyPrivacy
    private async checkAdBlockerLists(cookieName: string): Promise<boolean> {
        const sources = [
            'https://easylist.to/easylist/easyprivacy.txt',
            'https://easylist.to/easylist/easylist.txt'
        ];

        const escaped = escapeRegExp(cookieName);
        const cookieRegex = new RegExp(`(^|[^a-zA-Z0-9_])${escaped}([^a-zA-Z0-9_]|$)`, 'i');

        for (const url of sources) {
            try {
                const resp = await axios.get(url, {
                    timeout: this.searchTimeoutMs,
                    headers: { 'User-Agent': this.userAgent }
                });

                const body = String(resp.data || '');
                if (body && cookieRegex.test(body)) {
                    return true;
                }
            } catch (error) {
                logger.warn({ err: error, url }, 'Failed to check ad blocker list');
            }
        }

        return false;
    }

    // Check public cookie databases
    private async checkPublicDatabases(cookieName: string): Promise<boolean> {
        const checks = [
            `https://cookiepedia.co.uk/cookies/${encodeURIComponent(cookieName)}`,
            `https://cookiedatabase.org/?s=${encodeURIComponent(cookieName)}`
        ];

        for (const url of checks) {
            try {
                const resp = await axios.get(url, {
                    timeout: this.searchTimeoutMs,
                    headers: { 'User-Agent': this.userAgent },
                    validateStatus: (status) => status < 500
                });

                if (resp.status >= 400) continue;

                const html = String(resp.data || '');
                const $ = cheerio.load(html);
                const text = $('body').text().toLowerCase();
                if (text.includes(cookieName.toLowerCase())) {
                    return true;
                }
            } catch (error) {
                logger.warn({ err: error, url }, 'Public database check failed');
            }
        }

        return false;
    }

    private inferCategoryFromName(cookieName: string): string | null {
        const n = cookieName.toLowerCase();
        if (/(_ga|analytics|amplitude|mixpanel|segment|_hj)/.test(n)) return 'analytics';
        if (/(_fb|ad|ads|pixel|doubleclick|ttwid|gcl)/.test(n)) return 'advertising';
        if (/(session|auth|token|csrf|xsrf|cf_)/.test(n)) return 'necessary';
        if (/(lang|theme|pref|consent|settings)/.test(n)) return 'functional';
        return null;
    }

    private async saveResearch(findings: CookieResearchFindings): Promise<void> {
        await pool.query(
            `INSERT INTO cookie_research (cookie_name, findings, researched_at)
             VALUES ($1, $2::jsonb, NOW())`,
            [findings.name, JSON.stringify(findings)]
        );
    }
}
