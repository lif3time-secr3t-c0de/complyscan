"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.COOKIE_COUNT = exports.IntelligentCookieDetector = exports.cookieDatabase = void 0;
const cookie_database_COMPLETE_1 = require("./cookie_database_COMPLETE");
// Minimal export for other modules needing public reference data
exports.cookieDatabase = {};
class IntelligentCookieDetector {
    constructor() {
        this.cookieDatabase = new Map();
        this.patternDatabase = new Map();
        this.buildDatabase();
    }
    buildDatabase() {
        for (const [name, signature] of Object.entries(cookie_database_COMPLETE_1.COMPLETE_COOKIE_DATABASE)) {
            this.cookieDatabase.set(name, signature);
            exports.cookieDatabase[name] = {
                purpose: signature.purpose,
                category: signature.category,
                common_on: signature.common_on
            };
        }
        const patterns = [
            { pattern: /^_ga_/, signature: { purpose: 'Google Analytics 4 tracking', company: 'Google', category: 'analytics', gdpr_classification: 'statistics', common_on: 'Global', risk_level: 'medium', requires_consent: true } },
            { pattern: /^_gat_gtag_/, signature: { purpose: 'Google Analytics throttling', company: 'Google', category: 'analytics', gdpr_classification: 'statistics', common_on: 'Global', risk_level: 'low', requires_consent: true } },
            { pattern: /^_dc_gtm_/, signature: { purpose: 'Google Tag Manager throttle', company: 'Google', category: 'analytics', gdpr_classification: 'statistics', common_on: 'Sites using GTM', risk_level: 'low', requires_consent: true } },
            { pattern: /^_hjSessionUser_/, signature: { purpose: 'Hotjar user tracking', company: 'Hotjar', category: 'analytics', gdpr_classification: 'statistics', common_on: 'UX research', risk_level: 'medium', requires_consent: true } },
            { pattern: /^_hjSession_/, signature: { purpose: 'Hotjar session tracking', company: 'Hotjar', category: 'analytics', gdpr_classification: 'statistics', common_on: 'UX research', risk_level: 'medium', requires_consent: true } },
            { pattern: /^_pk_/, signature: { purpose: 'Matomo (Piwik) analytics', company: 'Matomo', category: 'analytics', gdpr_classification: 'statistics', common_on: 'Self-hosted analytics', risk_level: 'medium', requires_consent: true } }
        ];
        patterns.forEach(({ pattern, signature }) => this.patternDatabase.set(pattern, signature));
    }
    identifyCookie(cookieName) {
        if (this.cookieDatabase.has(cookieName)) {
            return { signature: this.cookieDatabase.get(cookieName), method: 'database' };
        }
        for (const [pattern, signature] of this.patternDatabase.entries()) {
            if (pattern.test(cookieName)) {
                return { signature, method: 'pattern' };
            }
        }
        return { signature: null, method: 'unknown' };
    }
    analyzeCookies(cookies) {
        return cookies.map((cookie) => {
            const { signature, method } = this.identifyCookie(cookie.name);
            if (signature) {
                return {
                    name: cookie.name,
                    identified: true,
                    confidence: 1,
                    analysisMethod: method,
                    raw_value: cookie.value,
                    ...signature
                };
            }
            return {
                name: cookie.name,
                identified: false,
                confidence: 0,
                analysisMethod: 'unknown',
                raw_value: cookie.value,
                purpose: 'Unknown',
                company: 'Unknown',
                category: 'unknown',
                gdpr_classification: 'unknown',
                risk_level: 'medium',
                requires_consent: true,
                common_on: 'Unknown'
            };
        });
    }
}
exports.IntelligentCookieDetector = IntelligentCookieDetector;
exports.COOKIE_COUNT = cookie_database_COMPLETE_1.COOKIE_SIGNATURE_COUNT;
