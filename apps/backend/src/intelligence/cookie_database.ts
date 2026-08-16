import { COMPLETE_COOKIE_DATABASE, CookieSignature, COOKIE_SIGNATURE_COUNT } from './cookie_database_COMPLETE';

// Minimal export for other modules needing public reference data
export const cookieDatabase: Record<string, Pick<CookieSignature, 'purpose' | 'category' | 'common_on'>> = {};

export interface CookieAnalysisResult extends CookieSignature {
    name: string;
    identified: boolean;
    confidence: number;
    analysisMethod: 'database' | 'pattern' | 'unknown';
    raw_value: string;
}

export class IntelligentCookieDetector {
    private cookieDatabase: Map<string, CookieSignature>;
    private patternDatabase: Map<RegExp, CookieSignature>;

    constructor() {
        this.cookieDatabase = new Map();
        this.patternDatabase = new Map();
        this.buildDatabase();
    }

    private buildDatabase() {
        for (const [name, signature] of Object.entries(COMPLETE_COOKIE_DATABASE)) {
            this.cookieDatabase.set(name, signature);
            cookieDatabase[name] = {
                purpose: signature.purpose,
                category: signature.category,
                common_on: signature.common_on
            };
        }

        const patterns: Array<{ pattern: RegExp; signature: CookieSignature }> = [
            { pattern: /^_ga_/, signature: { purpose: 'Google Analytics 4 tracking', company: 'Google', category: 'analytics', gdpr_classification: 'statistics', common_on: 'Global', risk_level: 'medium', requires_consent: true } },
            { pattern: /^_gat_gtag_/, signature: { purpose: 'Google Analytics throttling', company: 'Google', category: 'analytics', gdpr_classification: 'statistics', common_on: 'Global', risk_level: 'low', requires_consent: true } },
            { pattern: /^_dc_gtm_/, signature: { purpose: 'Google Tag Manager throttle', company: 'Google', category: 'analytics', gdpr_classification: 'statistics', common_on: 'Sites using GTM', risk_level: 'low', requires_consent: true } },
            { pattern: /^_hjSessionUser_/, signature: { purpose: 'Hotjar user tracking', company: 'Hotjar', category: 'analytics', gdpr_classification: 'statistics', common_on: 'UX research', risk_level: 'medium', requires_consent: true } },
            { pattern: /^_hjSession_/, signature: { purpose: 'Hotjar session tracking', company: 'Hotjar', category: 'analytics', gdpr_classification: 'statistics', common_on: 'UX research', risk_level: 'medium', requires_consent: true } },
            { pattern: /^_pk_/, signature: { purpose: 'Matomo (Piwik) analytics', company: 'Matomo', category: 'analytics', gdpr_classification: 'statistics', common_on: 'Self-hosted analytics', risk_level: 'medium', requires_consent: true } }
        ];

        patterns.forEach(({ pattern, signature }) => this.patternDatabase.set(pattern, signature));
    }

    private identifyCookie(cookieName: string): { signature: CookieSignature | null; method: CookieAnalysisResult['analysisMethod'] } {
        if (this.cookieDatabase.has(cookieName)) {
            return { signature: this.cookieDatabase.get(cookieName)!, method: 'database' };
        }

        for (const [pattern, signature] of this.patternDatabase.entries()) {
            if (pattern.test(cookieName)) {
                return { signature, method: 'pattern' };
            }
        }

        return { signature: null, method: 'unknown' };
    }

    analyzeCookies(cookies: Array<{ name: string; value: string }>): CookieAnalysisResult[] {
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
                category: 'unknown' as const,
                gdpr_classification: 'unknown' as const,
                risk_level: 'medium' as const,
                requires_consent: true,
                common_on: 'Unknown'
            };
        });
    }
}

export const COOKIE_COUNT = COOKIE_SIGNATURE_COUNT;
