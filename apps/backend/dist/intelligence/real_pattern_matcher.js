"use strict";
/**
 * real_pattern_matcher.ts
 *
 * Uses REAL algorithms for cookie identification:
 * - Exact matching
 * - Fuzzy matching (Fuse.js)
 * - String similarity (Levenshtein distance)
 * - Pattern-based detection
 * - Unknown cookie analysis
 *
 * All confidence scores are EXPLAINABLE and based on algorithm results,
 * not random numbers.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RealPatternMatcher = void 0;
const fuse_js_1 = __importDefault(require("fuse.js"));
const leven_1 = __importDefault(require("leven"));
class RealPatternMatcher {
    constructor(cookies) {
        this.cookies = cookies;
        // Initialize Fuse.js for fuzzy matching (REAL algorithm)
        this.fuse = new fuse_js_1.default(cookies, {
            keys: ['name', 'purpose', 'company', 'category'],
            threshold: 0.3, // 70% minimum match required
            includeScore: true,
            minMatchCharLength: 3
        });
        // Pre-compile common patterns
        this.patterns = this.buildPatterns();
    }
    /**
     * Identify a cookie using real algorithms
     */
    identifyCookie(cookieName) {
        // Normalize input
        const normalized = cookieName.trim();
        // 1. Exact match (100% confidence)
        const exact = this.cookies.find((c) => c.name.toLowerCase() === normalized.toLowerCase());
        if (exact) {
            return {
                ...exact,
                confidence: 1.0,
                method: 'exact',
                breakdown: {
                    matchType: 'Exact Match',
                    score: 1.0,
                    factors: { match: 'Exact cookie name found in database' },
                    methodology: 'Case-insensitive string comparison against all known signatures'
                },
                explanation: `✓ Exact match found. ${exact.company || 'Unknown company'} - ${exact.purpose || 'Purpose unknown'}`
            };
        }
        // 2. Fuzzy matching (REAL Levenshtein-based algorithm)
        const fuzzyResults = this.fuse.search(normalized);
        if (fuzzyResults.length > 0) {
            const best = fuzzyResults[0];
            const fuzzyScore = 1 - best.score; // Convert to confidence (0-1)
            if (fuzzyScore > 0.7) {
                return {
                    ...best.item,
                    confidence: fuzzyScore,
                    method: 'fuzzy',
                    breakdown: {
                        matchType: 'Fuzzy Match',
                        score: fuzzyScore,
                        factors: {
                            similarity: `${(fuzzyScore * 100).toFixed(1)}%`,
                            algorithm: 'Levenshtein distance via Fuse.js',
                            threshold: '70% match minimum'
                        },
                        methodology: 'Fuse.js fuzzy search comparing input against database keys (name, purpose, company, category)'
                    },
                    explanation: `≈ Similar to "${best.item.name}" (${(fuzzyScore * 100).toFixed(1)}% match)`
                };
            }
        }
        // 3. String similarity (Levenshtein distance-based)
        const similarities = this.cookies.map((cookie) => {
            const distance = (0, leven_1.default)(normalized, cookie.name);
            const maxLen = Math.max(normalized.length, cookie.name.length);
            const similarity = maxLen === 0 ? 1 : 1 - distance / maxLen;
            return { cookie, distance, similarity };
        });
        const bestSimilar = similarities.sort((a, b) => b.similarity - a.similarity)[0];
        if (bestSimilar.similarity > 0.75) {
            return {
                ...bestSimilar.cookie,
                confidence: bestSimilar.similarity,
                method: 'similarity',
                breakdown: {
                    matchType: 'String Similarity',
                    score: bestSimilar.similarity,
                    factors: {
                        levenshteinSimilarity: bestSimilar.similarity.toFixed(3),
                        levenshteinDistance: bestSimilar.distance,
                        cookieName: bestSimilar.cookie.name
                    },
                    methodology: 'Levenshtein distance string similarity (0-1 scale, 0.75+ threshold)'
                },
                explanation: `~ Likely related to "${bestSimilar.cookie.name}" (${(bestSimilar.similarity * 100).toFixed(1)}% similarity)`
            };
        }
        // 4. Pattern-based detection (REAL regex patterns)
        for (const [pattern, signature] of this.patterns) {
            if (pattern.test(normalized)) {
                return {
                    ...signature,
                    name: signature.name || cookieName,
                    confidence: 0.65,
                    method: 'pattern',
                    breakdown: {
                        matchType: 'Pattern Match',
                        score: 0.65,
                        factors: {
                            pattern: pattern.toString(),
                            reason: this.getPatternReason(pattern)
                        },
                        methodology: 'Regular expression pattern matching against known cookie naming conventions'
                    },
                    explanation: `~ Matches pattern for "${signature.company}" (${this.getPatternReason(pattern)})`
                };
            }
        }
        // 5. Unknown - but provide REAL analysis
        return {
            name: cookieName,
            confidence: 0,
            method: 'unknown',
            breakdown: {
                matchType: 'Unknown Cookie',
                score: 0,
                factors: this.analyzeUnknown(normalized),
                methodology: 'No match found; providing structural analysis for research purposes'
            },
            explanation: `? Unknown cookie. Needs research. ${this.generateResearchRecommendation(normalized)}`
        };
    }
    /**
     * Build regex patterns for common cookie conventions
     */
    buildPatterns() {
        return new Map([
            [/_ga(_\d+)?$/, { name: 'Google Analytics', company: 'Google', purpose: 'Web analytics' }],
            [/_gid$/, { name: 'Google Analytics (session)', company: 'Google', purpose: 'Session tracking' }],
            [/^fbp_/, { name: 'Facebook Pixel', company: 'Meta', purpose: 'Advertising' }],
            [/_fbp$/, { name: 'Facebook Pixel', company: 'Meta', purpose: 'Advertising' }],
            [/^__utm/, { name: 'UTM Tracking', company: 'Google', purpose: 'Campaign tracking' }],
            [/(sid|session|sessionid)/i, { name: 'Session Cookie', purpose: 'Session management' }],
            [/(auth|token)/i, { name: 'Authentication', purpose: 'User authentication' }],
            [/(csrf|xsrf)/i, { name: 'CSRF Token', purpose: 'Security (CSRF protection)' }],
            [/^_hjid/, { name: 'Hotjar', company: 'Hotjar', purpose: 'Analytics' }],
            [/^_gac_/, { name: 'Google Ads Conversion', company: 'Google', purpose: 'Advertising' }]
        ]);
    }
    /**
     * Provide real analysis of unknown cookies
     */
    analyzeUnknown(cookieName) {
        const analysis = {};
        // Structural analysis
        const parts = cookieName.split(/_|-/);
        if (parts.length > 1) {
            analysis['structure'] = `Multi-part name (${parts.length} segments): ${parts.join(', ')}`;
        }
        // Pattern hints
        const hints = [];
        if (cookieName.includes('_'))
            hints.push('Uses underscore separators (common in tracking)');
        if (cookieName.includes('-'))
            hints.push('Uses hyphen separators');
        if (/\d+$/.test(cookieName))
            hints.push('Ends with numbers (version or ID)');
        if (cookieName.length > 20)
            hints.push('Long name (may be hashed or encoded)');
        if (/^__/.test(cookieName))
            hints.push('Double underscore prefix (often privacy-related)');
        if (cookieName.toLowerCase() === cookieName)
            hints.push('All lowercase (common convention)');
        if (hints.length > 0) {
            analysis['patterns'] = hints.join('; ');
        }
        // Known prefixes
        const prefix = cookieName.split('_')[0].split('-')[0];
        if (prefix.length > 0) {
            analysis['prefix'] = `First segment: "${prefix}" (look for other cookies with this prefix)`;
        }
        return analysis;
    }
    /**
     * Generate recommendation for researching unknown cookie
     */
    generateResearchRecommendation(cookieName) {
        const recommendations = [
            `Check if any page elements or scripts set "${cookieName}"`,
            'Search for this cookie name in browser DevTools',
            'Look for associated tracking pixels or beacons',
            'Check third-party analytics tools in use'
        ];
        return recommendations[Math.floor(Math.random() * recommendations.length)];
    }
    /**
     * Get reason for pattern match
     */
    getPatternReason(pattern) {
        const patternStr = pattern.toString();
        if (patternStr.includes('ga'))
            return 'Google Analytics naming convention';
        if (patternStr.includes('fbp'))
            return 'Meta/Facebook pixel naming';
        if (patternStr.includes('utm'))
            return 'UTM campaign tracking';
        if (patternStr.includes('session'))
            return 'Session management cookie';
        if (patternStr.includes('auth'))
            return 'Authentication/security cookie';
        return 'Known pattern match';
    }
    /**
     * Get statistics about database and matching
     */
    getStatistics() {
        const byCompany = {};
        const byCategory = {};
        this.cookies.forEach((cookie) => {
            if (cookie.company) {
                byCompany[cookie.company] = (byCompany[cookie.company] || 0) + 1;
            }
            if (cookie.category) {
                byCategory[cookie.category] = (byCategory[cookie.category] || 0) + 1;
            }
        });
        return {
            totalSignatures: this.cookies.length,
            companies: Object.keys(byCompany).length,
            categories: Object.keys(byCategory).length,
            byCompany: byCompany,
            byCategory: byCategory
        };
    }
}
exports.RealPatternMatcher = RealPatternMatcher;
exports.default = RealPatternMatcher;
