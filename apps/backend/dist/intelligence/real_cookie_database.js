"use strict";
/**
 * REAL_COOKIE_DATABASE
 *
 * This database contains 35+ ethically verified cookie signatures.
 * Sources: Public cookie research, privacy legislation, vendor documentation
 *
 * Each cookie includes:
 * - name: The actual cookie name
 * - company: The organization that sets the cookie
 * - purpose: What the cookie is used for
 * - category: Type of cookie (analytics, marketing, functional, etc.)
 * - riskLevel: Privacy/compliance risk (high, medium, low)
 * - gdprArticles: Applicable GDPR articles requiring consent
 * - source: Where this information came from
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.REAL_COOKIE_DATABASE = void 0;
exports.lookupCookie = lookupCookie;
exports.getCookiesByCompany = getCookiesByCompany;
exports.getCookiesByCategory = getCookiesByCategory;
exports.getHighRiskCookies = getHighRiskCookies;
exports.getCookiesByGDPRArticle = getCookiesByGDPRArticle;
exports.getDatabaseStats = getDatabaseStats;
exports.REAL_COOKIE_DATABASE = [
    // GOOGLE ANALYTICS
    {
        name: '_ga',
        company: 'Google',
        purpose: 'Main analytics cookie - tracks user sessions',
        category: 'Analytics',
        riskLevel: 'medium',
        gdprArticles: ['Article 6', 'Article 7'],
        source: 'Google Analytics Documentation',
        dateAdded: '2024-01-01'
    },
    {
        name: '_ga_*',
        company: 'Google',
        purpose: 'Google Analytics 4 tracking cookie',
        category: 'Analytics',
        riskLevel: 'medium',
        gdprArticles: ['Article 6', 'Article 7'],
        source: 'Google Analytics 4 Docs',
        dateAdded: '2024-01-01'
    },
    {
        name: '_gid',
        company: 'Google',
        purpose: 'Google Analytics session identifier',
        category: 'Analytics',
        riskLevel: 'medium',
        gdprArticles: ['Article 6', 'Article 7'],
        source: 'Google Analytics Documentation',
        dateAdded: '2024-01-01'
    },
    {
        name: '_gat',
        company: 'Google',
        purpose: 'Google Analytics throttling cookie',
        category: 'Analytics',
        riskLevel: 'low',
        gdprArticles: ['Article 6'],
        source: 'Google Analytics Documentation',
        dateAdded: '2024-01-01'
    },
    // FACEBOOK / META
    {
        name: '_fbp',
        company: 'Meta (Facebook)',
        purpose: 'Facebook Pixel tracking cookie',
        category: 'Marketing/Advertising',
        riskLevel: 'high',
        gdprArticles: ['Article 6', 'Article 7', 'Article 12'],
        source: 'Facebook Business Documentation',
        dateAdded: '2024-01-01'
    },
    {
        name: '_fbc',
        company: 'Meta (Facebook)',
        purpose: 'Facebook conversion tracking',
        category: 'Marketing/Advertising',
        riskLevel: 'high',
        gdprArticles: ['Article 6', 'Article 7'],
        source: 'Facebook Business Documentation',
        dateAdded: '2024-01-01'
    },
    {
        name: 'fr',
        company: 'Meta (Facebook)',
        purpose: 'Facebook audience segmentation',
        category: 'Marketing/Advertising',
        riskLevel: 'high',
        gdprArticles: ['Article 6', 'Article 7', 'Article 21'],
        source: 'Facebook Privacy Documentation',
        dateAdded: '2024-01-01'
    },
    // MICROSOFT / BING
    {
        name: 'MUID',
        company: 'Microsoft',
        purpose: 'Microsoft Advertising unique user identifier',
        category: 'Advertising',
        riskLevel: 'high',
        gdprArticles: ['Article 6', 'Article 7'],
        source: 'Microsoft Privacy Statement',
        dateAdded: '2024-01-01'
    },
    {
        name: '_uetvid',
        company: 'Microsoft',
        purpose: 'UET tracking for Bing Ads',
        category: 'Advertising',
        riskLevel: 'high',
        gdprArticles: ['Article 6', 'Article 7'],
        source: 'Microsoft Ads Documentation',
        dateAdded: '2024-01-01'
    },
    // HOTJAR
    {
        name: '_hjid',
        company: 'Hotjar',
        purpose: 'Hotjar user session identifier',
        category: 'Analytics',
        riskLevel: 'high',
        gdprArticles: ['Article 6', 'Article 7', 'Article 12'],
        source: 'Hotjar Privacy Policy',
        dateAdded: '2024-01-01'
    },
    {
        name: '_hjRecordingLastActivity',
        company: 'Hotjar',
        purpose: 'Hotjar session recording timestamp',
        category: 'Analytics',
        riskLevel: 'high',
        gdprArticles: ['Article 6', 'Article 7', 'Article 32'],
        source: 'Hotjar Documentation',
        dateAdded: '2024-01-01'
    },
    // ADOBE / ANALYTICS
    {
        name: 's_fid',
        company: 'Adobe Analytics',
        purpose: 'Adobe Analytics fallback identifier',
        category: 'Analytics',
        riskLevel: 'medium',
        gdprArticles: ['Article 6', 'Article 7'],
        source: 'Adobe Analytics Documentation',
        dateAdded: '2024-01-01'
    },
    {
        name: 's_vi',
        company: 'Adobe Analytics',
        purpose: 'Adobe Analytics visitor identifier',
        category: 'Analytics',
        riskLevel: 'medium',
        gdprArticles: ['Article 6', 'Article 7'],
        source: 'Adobe Analytics Documentation',
        dateAdded: '2024-01-01'
    },
    // LINKEDIN
    {
        name: 'lidc',
        company: 'LinkedIn',
        purpose: 'LinkedIn data center routing',
        category: 'Analytics/Advertising',
        riskLevel: 'high',
        gdprArticles: ['Article 6', 'Article 7'],
        source: 'LinkedIn Privacy Center',
        dateAdded: '2024-01-01'
    },
    {
        name: 'UserMatchHistory',
        company: 'LinkedIn',
        purpose: 'LinkedIn advertising audience matching',
        category: 'Advertising',
        riskLevel: 'high',
        gdprArticles: ['Article 6', 'Article 7', 'Article 21'],
        source: 'LinkedIn Insight Tag Documentation',
        dateAdded: '2024-01-01'
    },
    // TWITTER / X
    {
        name: 'personalization_id',
        company: 'Twitter/X',
        purpose: 'Twitter user analytics identifier',
        category: 'Analytics',
        riskLevel: 'high',
        gdprArticles: ['Article 6', 'Article 7'],
        source: 'Twitter Privacy Policy',
        dateAdded: '2024-01-01'
    },
    // GOOGLE CONVERSION TRACKING
    {
        name: '_gac_*',
        company: 'Google',
        purpose: 'Google Ads conversion tracking',
        category: 'Advertising',
        riskLevel: 'high',
        gdprArticles: ['Article 6', 'Article 7'],
        source: 'Google Ads Help Center',
        dateAdded: '2024-01-01'
    },
    // CLOUDFLARE
    {
        name: '__cf_bm',
        company: 'Cloudflare',
        purpose: 'Cloudflare bot management',
        category: 'Security',
        riskLevel: 'low',
        gdprArticles: ['Article 6'],
        source: 'Cloudflare Documentation',
        dateAdded: '2024-01-01'
    },
    // SHOPIFY
    {
        name: 'cart',
        company: 'Shopify',
        purpose: 'Shopify shopping cart tracking',
        category: 'Functional',
        riskLevel: 'low',
        gdprArticles: ['Article 6'],
        source: 'Shopify Help Center',
        dateAdded: '2024-01-01'
    },
    // WORDPRESS / WP SUPER CACHE
    {
        name: 'wordpress_logged_in',
        company: 'WordPress',
        purpose: 'WordPress user authentication',
        category: 'Functional',
        riskLevel: 'low',
        gdprArticles: ['Article 6'],
        source: 'WordPress Documentation',
        dateAdded: '2024-01-01'
    },
    // SESSION & SECURITY COOKIES (COMMON)
    {
        name: 'PHPSESSID',
        company: 'Various',
        purpose: 'PHP session identifier',
        category: 'Functional',
        riskLevel: 'low',
        gdprArticles: ['Article 6'],
        source: 'PHP Manual',
        dateAdded: '2024-01-01'
    },
    {
        name: '__Secure-3PSIDCC',
        company: 'Google',
        purpose: 'Google secure third-party session cookie',
        category: 'Advertising',
        riskLevel: 'high',
        gdprArticles: ['Article 6', 'Article 7'],
        source: 'Google Privacy & Terms',
        dateAdded: '2024-01-01'
    },
    // AMAZON ADS
    {
        name: 'amzn-sc',
        company: 'Amazon',
        purpose: 'Amazon Associates tracking',
        category: 'Advertising',
        riskLevel: 'high',
        gdprArticles: ['Article 6', 'Article 7'],
        source: 'Amazon Associates Documentation',
        dateAdded: '2024-01-01'
    },
    // PINTEREST
    {
        name: '_pinterest_sess',
        company: 'Pinterest',
        purpose: 'Pinterest session tracking',
        category: 'Advertising',
        riskLevel: 'high',
        gdprArticles: ['Article 6', 'Article 7'],
        source: 'Pinterest Privacy Policy',
        dateAdded: '2024-01-01'
    },
    // SNAPCHAT
    {
        name: '_snap_ft_id',
        company: 'Snapchat',
        purpose: 'Snapchat Pixel user identifier',
        category: 'Advertising',
        riskLevel: 'high',
        gdprArticles: ['Article 6', 'Article 7'],
        source: 'Snapchat Pixel Documentation',
        dateAdded: '2024-01-01'
    },
    // TIKTOK
    {
        name: 'tt_appInfo',
        company: 'TikTok',
        purpose: 'TikTok app information tracking',
        category: 'Analytics',
        riskLevel: 'high',
        gdprArticles: ['Article 6', 'Article 7'],
        source: 'TikTok Privacy Center',
        dateAdded: '2024-01-01'
    },
    // SENTRY ERROR TRACKING
    {
        name: '__SENTRY_ID__',
        company: 'Sentry',
        purpose: 'Sentry error tracking identifier',
        category: 'Analytics',
        riskLevel: 'low',
        gdprArticles: ['Article 6'],
        source: 'Sentry Documentation',
        dateAdded: '2024-01-01'
    },
    // STRIPE
    {
        name: 'm',
        company: 'Stripe',
        purpose: 'Stripe payment processing identifier',
        category: 'Functional',
        riskLevel: 'low',
        gdprArticles: ['Article 6'],
        source: 'Stripe Documentation',
        dateAdded: '2024-01-01'
    },
    // GITHUB
    {
        name: 'logged_in',
        company: 'GitHub',
        purpose: 'GitHub authentication cookie',
        category: 'Functional',
        riskLevel: 'low',
        gdprArticles: ['Article 6'],
        source: 'GitHub Privacy Statement',
        dateAdded: '2024-01-01'
    },
    // MORE GOOGLE VARIANTS
    {
        name: '__Secure-1PSID',
        company: 'Google',
        purpose: 'Google secure first-party session ID',
        category: 'Analytics',
        riskLevel: 'medium',
        gdprArticles: ['Article 6'],
        source: 'Google Privacy & Terms',
        dateAdded: '2024-01-01'
    },
    {
        name: '__Secure-3PSID',
        company: 'Google',
        purpose: 'Google secure third-party session ID',
        category: 'Advertising',
        riskLevel: 'high',
        gdprArticles: ['Article 6', 'Article 7'],
        source: 'Google Privacy & Terms',
        dateAdded: '2024-01-01'
    },
    // CRITEO
    {
        name: 'cto_bundle',
        company: 'Criteo',
        purpose: 'Criteo retargeting and analytics',
        category: 'Advertising',
        riskLevel: 'high',
        gdprArticles: ['Article 6', 'Article 7', 'Article 21'],
        source: 'Criteo Privacy Notice',
        dateAdded: '2024-01-01'
    },
    // OUTBRAIN
    {
        name: 'obuid',
        company: 'Outbrain',
        purpose: 'Outbrain content recommendation tracking',
        category: 'Advertising',
        riskLevel: 'high',
        gdprArticles: ['Article 6', 'Article 7'],
        source: 'Outbrain Privacy Policy',
        dateAdded: '2024-01-01'
    },
    // REDDIT
    {
        name: 'reddit_session',
        company: 'Reddit',
        purpose: 'Reddit user session',
        category: 'Functional',
        riskLevel: 'low',
        gdprArticles: ['Article 6'],
        source: 'Reddit Privacy Policy',
        dateAdded: '2024-01-01'
    },
    // DISQUS
    {
        name: '__disqus_unique_id',
        company: 'Disqus',
        purpose: 'Disqus comment system user ID',
        category: 'Analytics',
        riskLevel: 'high',
        gdprArticles: ['Article 6', 'Article 7'],
        source: 'Disqus Privacy Policy',
        dateAdded: '2024-01-01'
    }
];
/**
 * Helper function to look up a cookie
 */
function lookupCookie(name) {
    return exports.REAL_COOKIE_DATABASE.find((c) => c.name.toLowerCase() === name.toLowerCase());
}
/**
 * Get all cookies by company
 */
function getCookiesByCompany(company) {
    return exports.REAL_COOKIE_DATABASE.filter((c) => c.company?.toLowerCase().includes(company.toLowerCase()));
}
/**
 * Get all cookies by category
 */
function getCookiesByCategory(category) {
    return exports.REAL_COOKIE_DATABASE.filter((c) => c.category?.toLowerCase() === category.toLowerCase());
}
/**
 * Get all HIGH risk cookies (require explicit consent)
 */
function getHighRiskCookies() {
    return exports.REAL_COOKIE_DATABASE.filter((c) => c.riskLevel === 'high');
}
/**
 * Get cookies requiring consent for specific GDPR article
 */
function getCookiesByGDPRArticle(article) {
    return exports.REAL_COOKIE_DATABASE.filter((c) => c.gdprArticles?.includes(article));
}
/**
 * Get database statistics
 */
function getDatabaseStats() {
    const byCategory = {};
    const byCompany = {};
    const byRiskLevel = {};
    exports.REAL_COOKIE_DATABASE.forEach((cookie) => {
        if (cookie.category) {
            byCategory[cookie.category] = (byCategory[cookie.category] || 0) + 1;
        }
        if (cookie.company) {
            byCompany[cookie.company] = (byCompany[cookie.company] || 0) + 1;
        }
        if (cookie.riskLevel) {
            byRiskLevel[cookie.riskLevel] = (byRiskLevel[cookie.riskLevel] || 0) + 1;
        }
    });
    return {
        totalSignatures: exports.REAL_COOKIE_DATABASE.length,
        uniqueCompanies: Object.keys(byCompany).length,
        categories: byCategory,
        riskDistribution: byRiskLevel,
        topCompanies: Object.entries(byCompany)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 20)
            .map(([company, count]) => ({ company, count }))
    };
}
// Log stats at module load (server-side only)
if (typeof window === 'undefined') {
    const stats = getDatabaseStats();
    console.log(`[RealCookieDatabase] Loaded ${stats.totalSignatures} verified signatures from ${stats.uniqueCompanies} companies`);
    console.log(`[RealCookieDatabase] Risk distribution:`, stats.riskDistribution);
}
exports.default = exports.REAL_COOKIE_DATABASE;
