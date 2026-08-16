"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CookieResearchService = void 0;
const axios_1 = __importDefault(require("axios"));
const cheerio = __importStar(require("cheerio"));
const db_1 = __importDefault(require("../db"));
const logger_1 = require("../utils/logger");
function escapeRegExp(input) {
    return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
class CookieResearchService {
    constructor() {
        this.searchTimeoutMs = Number(process.env.COOKIE_RESEARCH_TIMEOUT_MS || 12000);
        this.userAgent = process.env.COOKIE_RESEARCH_USER_AGENT ||
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
    }
    // Auto-research unknown cookies
    async researchCookie(cookieName) {
        const normalizedName = (cookieName || '').trim();
        if (!normalizedName) {
            throw new Error('Cookie name is required for research');
        }
        logger_1.logger.info({ cookieName: normalizedName }, 'Starting cookie research');
        const findings = {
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
        }
        else {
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
        logger_1.logger.info({
            cookieName: normalizedName,
            confidence: findings.confidence,
            sourceCount: findings.sources.length,
            patternCount: findings.patterns.length
        }, 'Cookie research complete');
        return findings;
    }
    // Search Google programmatically (SerpAPI if key present; fallback to DuckDuckGo HTML results)
    async searchGoogle(query) {
        const q = `${query} cookie`;
        const serpApiKey = process.env.SERPAPI_KEY;
        if (serpApiKey) {
            try {
                const resp = await axios_1.default.get('https://serpapi.com/search.json', {
                    params: {
                        engine: 'google',
                        q,
                        api_key: serpApiKey
                    },
                    timeout: this.searchTimeoutMs
                });
                const organic = Array.isArray(resp.data?.organic_results) ? resp.data.organic_results : [];
                return organic.slice(0, 5).map((result) => ({
                    title: String(result.title || 'Search result'),
                    url: String(result.link || ''),
                    snippet: result.snippet ? String(result.snippet) : undefined,
                    sourceType: 'search'
                })).filter((row) => !!row.url);
            }
            catch (error) {
                logger_1.logger.warn({ err: error, query }, 'SerpAPI lookup failed, falling back to HTML search');
            }
        }
        // Fallback with no API key
        try {
            const resp = await axios_1.default.get('https://duckduckgo.com/html/', {
                params: { q },
                timeout: this.searchTimeoutMs,
                headers: { 'User-Agent': this.userAgent }
            });
            const html = String(resp.data || '');
            const $ = cheerio.load(html);
            const rows = [];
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
        }
        catch (error) {
            logger_1.logger.warn({ err: error, query }, 'Fallback HTML search failed');
            return [];
        }
    }
    // Check against known regex patterns
    async checkPatterns(cookieName) {
        try {
            const result = await db_1.default.query(`SELECT id, pattern, company, category, description, confidence
                 FROM cookie_patterns
                 WHERE $1 ~* pattern
                 ORDER BY confidence DESC NULLS LAST, id ASC`, [cookieName]);
            return result.rows || [];
        }
        catch (error) {
            logger_1.logger.warn({ err: error, cookieName }, 'Pattern lookup failed');
            return [];
        }
    }
    // Check EasyList / EasyPrivacy
    async checkAdBlockerLists(cookieName) {
        const sources = [
            'https://easylist.to/easylist/easyprivacy.txt',
            'https://easylist.to/easylist/easylist.txt'
        ];
        const escaped = escapeRegExp(cookieName);
        const cookieRegex = new RegExp(`(^|[^a-zA-Z0-9_])${escaped}([^a-zA-Z0-9_]|$)`, 'i');
        for (const url of sources) {
            try {
                const resp = await axios_1.default.get(url, {
                    timeout: this.searchTimeoutMs,
                    headers: { 'User-Agent': this.userAgent }
                });
                const body = String(resp.data || '');
                if (body && cookieRegex.test(body)) {
                    return true;
                }
            }
            catch (error) {
                logger_1.logger.warn({ err: error, url }, 'Failed to check ad blocker list');
            }
        }
        return false;
    }
    // Check public cookie databases
    async checkPublicDatabases(cookieName) {
        const checks = [
            `https://cookiepedia.co.uk/cookies/${encodeURIComponent(cookieName)}`,
            `https://cookiedatabase.org/?s=${encodeURIComponent(cookieName)}`
        ];
        for (const url of checks) {
            try {
                const resp = await axios_1.default.get(url, {
                    timeout: this.searchTimeoutMs,
                    headers: { 'User-Agent': this.userAgent },
                    validateStatus: (status) => status < 500
                });
                if (resp.status >= 400)
                    continue;
                const html = String(resp.data || '');
                const $ = cheerio.load(html);
                const text = $('body').text().toLowerCase();
                if (text.includes(cookieName.toLowerCase())) {
                    return true;
                }
            }
            catch (error) {
                logger_1.logger.warn({ err: error, url }, 'Public database check failed');
            }
        }
        return false;
    }
    inferCategoryFromName(cookieName) {
        const n = cookieName.toLowerCase();
        if (/(_ga|analytics|amplitude|mixpanel|segment|_hj)/.test(n))
            return 'analytics';
        if (/(_fb|ad|ads|pixel|doubleclick|ttwid|gcl)/.test(n))
            return 'advertising';
        if (/(session|auth|token|csrf|xsrf|cf_)/.test(n))
            return 'necessary';
        if (/(lang|theme|pref|consent|settings)/.test(n))
            return 'functional';
        return null;
    }
    async saveResearch(findings) {
        await db_1.default.query(`INSERT INTO cookie_research (cookie_name, findings, researched_at)
             VALUES ($1, $2::jsonb, NOW())`, [findings.name, JSON.stringify(findings)]);
    }
}
exports.CookieResearchService = CookieResearchService;
