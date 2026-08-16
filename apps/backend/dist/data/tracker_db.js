"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectTracker = exports.KNOWN_TRACKERS = void 0;
exports.KNOWN_TRACKERS = [
    {
        id: 'google_analytics',
        name: 'Google Analytics',
        category: 'Analytics',
        patterns: [
            'google-analytics.com/analytics.js',
            'googletagmanager.com/gtag/js',
            '_ga',
            '_gid'
        ]
    },
    {
        id: 'facebook_pixel',
        name: 'Facebook Pixel',
        category: 'Advertising',
        patterns: [
            'connect.facebook.net',
            'facebook.com/tr',
            '_fbp'
        ]
    },
    {
        id: 'hotjar',
        name: 'Hotjar',
        category: 'Analytics',
        patterns: [
            'static.hotjar.com',
            'script.hotjar.com',
            '_hjSession'
        ]
    },
    {
        id: 'tiktok_pixel',
        name: 'TikTok Pixel',
        category: 'Advertising',
        patterns: [
            'analytics.tiktok.com',
            'ttq.load'
        ]
    },
    {
        id: 'stripe',
        name: 'Stripe',
        category: 'Necessary',
        patterns: [
            'js.stripe.com',
            'm.stripe.network'
        ]
    },
    {
        id: 'intercom',
        name: 'Intercom',
        category: 'Functional',
        patterns: [
            'widget.intercom.io',
            'js.intercomcdn.com'
        ]
    }
];
const detectTracker = (url, cookieName) => {
    for (const tracker of exports.KNOWN_TRACKERS) {
        // Check URL patterns
        if (url) {
            for (const pattern of tracker.patterns) {
                if (url.includes(pattern))
                    return tracker;
            }
        }
        // Check Cookie patterns
        if (cookieName) {
            for (const pattern of tracker.patterns) {
                if (cookieName.includes(pattern))
                    return tracker;
            }
        }
    }
    return null;
};
exports.detectTracker = detectTracker;
