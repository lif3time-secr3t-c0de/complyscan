export interface CookieSignature {
    purpose: string;
    company: string;
    category: 'necessary' | 'analytics' | 'advertising' | 'security' | 'functional' | 'unknown';
    gdpr_classification: 'essential' | 'statistics' | 'marketing' | 'preferences' | 'unknown';
    common_on: string;
    risk_level: 'low' | 'medium' | 'high';
    requires_consent: boolean;
}

export const COMPLETE_COOKIE_DATABASE: Record<string, CookieSignature> = {
    // === GOOGLE ECOSYSTEM ===
    '_ga': { purpose: 'Google Analytics primary tracker', company: 'Google', category: 'analytics', gdpr_classification: 'statistics', common_on: 'Global', risk_level: 'medium', requires_consent: true },
    '_gid': { purpose: 'Google Analytics session identifier', company: 'Google', category: 'analytics', gdpr_classification: 'statistics', common_on: 'Global', risk_level: 'medium', requires_consent: true },
    '_gat': { purpose: 'Google Analytics rate limiting', company: 'Google', category: 'analytics', gdpr_classification: 'statistics', common_on: 'Global', risk_level: 'low', requires_consent: true },
    '_gcl_au': { purpose: 'Google Ads conversion linker', company: 'Google', category: 'advertising', gdpr_classification: 'marketing', common_on: 'Global', risk_level: 'high', requires_consent: true },
    '_gaexp': { purpose: 'Google Optimize experiment assignment', company: 'Google', category: 'analytics', gdpr_classification: 'statistics', common_on: 'A/B testing', risk_level: 'medium', requires_consent: true },
    'AMP_TOKEN': { purpose: 'Google AMP client ID', company: 'Google', category: 'analytics', gdpr_classification: 'statistics', common_on: 'AMP pages', risk_level: 'medium', requires_consent: true },
    'AEC': { purpose: 'Google Ads fraud prevention', company: 'Google', category: 'advertising', gdpr_classification: 'marketing', common_on: 'Global', risk_level: 'high', requires_consent: true },
    'NID': { purpose: 'Google Search preferences', company: 'Google', category: 'functional', gdpr_classification: 'preferences', common_on: 'Google Search', risk_level: 'medium', requires_consent: true },
    'CONSENT': { purpose: 'Google consent state', company: 'Google', category: 'necessary', gdpr_classification: 'essential', common_on: 'Global', risk_level: 'low', requires_consent: false },
    'SOCS': { purpose: 'Google consent mode manager', company: 'Google', category: 'necessary', gdpr_classification: 'essential', common_on: 'Global', risk_level: 'low', requires_consent: false },
    '1P_JAR': { purpose: 'Google advertising tracking', company: 'Google', category: 'advertising', gdpr_classification: 'marketing', common_on: 'Google Properties', risk_level: 'high', requires_consent: true },
    'AID': { purpose: 'Google ad-syncing across devices', company: 'Google', category: 'advertising', gdpr_classification: 'marketing', common_on: 'Google properties', risk_level: 'high', requires_consent: true },
    '__Secure-3PSID': { purpose: 'Google profile building for ads', company: 'Google', category: 'advertising', gdpr_classification: 'marketing', common_on: 'Youtube/Search', risk_level: 'high', requires_consent: true },
    '__Secure-3PAPISID': { purpose: 'Google account security & profiling', company: 'Google', category: 'security', gdpr_classification: 'essential', common_on: 'Global', risk_level: 'low', requires_consent: false },
    'OTZ': { purpose: 'Google Search optimization', company: 'Google', category: 'analytics', gdpr_classification: 'statistics', common_on: 'Google Search', risk_level: 'medium', requires_consent: true },
    'DV': { purpose: 'Google user preference tracking', company: 'Google', category: 'functional', gdpr_classification: 'preferences', common_on: 'Google Search', risk_level: 'low', requires_consent: true },
    'IDE': { purpose: 'DoubleClick advertising measurement', company: 'Google', category: 'advertising', gdpr_classification: 'marketing', common_on: 'Global', risk_level: 'high', requires_consent: true },
    'ANID': { purpose: 'Google Ads personalization', company: 'Google', category: 'advertising', gdpr_classification: 'marketing', common_on: 'Google properties', risk_level: 'high', requires_consent: true },
    'SID': { purpose: 'Google account security', company: 'Google', category: 'security', gdpr_classification: 'essential', common_on: 'Google properties', risk_level: 'low', requires_consent: false },
    'HSID': { purpose: 'Google account fraud prevention', company: 'Google', category: 'security', gdpr_classification: 'essential', common_on: 'Google properties', risk_level: 'low', requires_consent: false },
    'SAPISID': { purpose: 'Google profile-based ads', company: 'Google', category: 'advertising', gdpr_classification: 'marketing', common_on: 'Google properties', risk_level: 'high', requires_consent: true },

    // === META / FACEBOOK ===
    'fr': { purpose: 'Facebook advertising measurement', company: 'Meta', category: 'advertising', gdpr_classification: 'marketing', common_on: 'Global', risk_level: 'high', requires_consent: true },
    '_fbp': { purpose: 'Facebook Pixel browser identifier', company: 'Meta', category: 'advertising', gdpr_classification: 'marketing', common_on: 'Global', risk_level: 'high', requires_consent: true },
    'datr': { purpose: 'Meta browser fraud prevention', company: 'Meta', category: 'security', gdpr_classification: 'essential', common_on: 'Meta Platform', risk_level: 'low', requires_consent: false },
    'sb': { purpose: 'Facebook browser identification', company: 'Meta', category: 'advertising', gdpr_classification: 'marketing', common_on: 'Facebook platform', risk_level: 'high', requires_consent: true },
    'wd': { purpose: 'Facebook browser window dimensions', company: 'Meta', category: 'necessary', gdpr_classification: 'essential', common_on: 'Facebook', risk_level: 'low', requires_consent: false },
    'xs': { purpose: 'Facebook session identifier', company: 'Meta', category: 'necessary', gdpr_classification: 'essential', common_on: 'Facebook', risk_level: 'low', requires_consent: false },
    'c_user': { purpose: 'Facebook user ID', company: 'Meta', category: 'necessary', gdpr_classification: 'essential', common_on: 'Facebook', risk_level: 'low', requires_consent: false },

    // === LINKEDIN ===
    'li_at': { purpose: 'LinkedIn authentication', company: 'LinkedIn', category: 'necessary', gdpr_classification: 'essential', common_on: 'LinkedIn Platform', risk_level: 'low', requires_consent: false },
    'li_rm': { purpose: 'LinkedIn remember me token', company: 'LinkedIn', category: 'necessary', gdpr_classification: 'essential', common_on: 'LinkedIn', risk_level: 'low', requires_consent: false },
    'bcookie': { purpose: 'LinkedIn browser identifier', company: 'LinkedIn', category: 'analytics', gdpr_classification: 'statistics', common_on: 'LinkedIn & Integrations', risk_level: 'medium', requires_consent: true },
    'bscookie': { purpose: 'LinkedIn secure browser record', company: 'LinkedIn', category: 'analytics', gdpr_classification: 'statistics', common_on: 'LinkedIn', risk_level: 'medium', requires_consent: true },
    'lidc': { purpose: 'LinkedIn routing & load balancing', company: 'LinkedIn', category: 'necessary', gdpr_classification: 'essential', common_on: 'LinkedIn', risk_level: 'low', requires_consent: false },
    'lang': { purpose: 'LinkedIn language preference', company: 'LinkedIn', category: 'functional', gdpr_classification: 'preferences', common_on: 'LinkedIn', risk_level: 'low', requires_consent: false },
    'UserMatchHistory': { purpose: 'LinkedIn Ads sync', company: 'LinkedIn', category: 'advertising', gdpr_classification: 'marketing', common_on: 'LinkedIn Ads sites', risk_level: 'high', requires_consent: true },
    'liap': { purpose: 'LinkedIn analytics and ads', company: 'LinkedIn', category: 'advertising', gdpr_classification: 'marketing', common_on: 'LinkedIn', risk_level: 'high', requires_consent: true },

    // === ADOBE EXPERIENCE CLOUD ===
    'AMCV_': { purpose: 'Adobe Marketing Cloud visitor ID', company: 'Adobe', category: 'analytics', gdpr_classification: 'statistics', common_on: 'Enterprise SaaS', risk_level: 'medium', requires_consent: true },
    'mbox': { purpose: 'Adobe Target optimization', company: 'Adobe', category: 'functional', gdpr_classification: 'preferences', common_on: 'Enterprise sites', risk_level: 'low', requires_consent: true },
    's_ecid': { purpose: 'Adobe Analytics persistent ID', company: 'Adobe', category: 'analytics', gdpr_classification: 'statistics', common_on: 'Enterprise commerce', risk_level: 'medium', requires_consent: true },
    's_cc': { purpose: 'Adobe Analytics cookie check', company: 'Adobe', category: 'necessary', gdpr_classification: 'essential', common_on: 'Adobe Analytics', risk_level: 'low', requires_consent: false },

    // === MICROSOFT / BING / CLARITY ===
    'MUID': { purpose: 'Microsoft advertising & tracking', company: 'Microsoft', category: 'advertising', gdpr_classification: 'marketing', common_on: 'Global', risk_level: 'high', requires_consent: true },
    '_clck': { purpose: 'Microsoft Clarity user ID', company: 'Microsoft', category: 'analytics', gdpr_classification: 'statistics', common_on: 'SaaS sites', risk_level: 'medium', requires_consent: true },
    '_clsk': { purpose: 'Microsoft Clarity session ID', company: 'Microsoft', category: 'analytics', gdpr_classification: 'statistics', common_on: 'SaaS sites', risk_level: 'medium', requires_consent: true },
    '_uetsid': { purpose: 'Microsoft Bing Ads session', company: 'Microsoft', category: 'advertising', gdpr_classification: 'marketing', common_on: 'Bing Ads sites', risk_level: 'high', requires_consent: true },
    '_uetvid': { purpose: 'Microsoft Bing Ads visitor ID', company: 'Microsoft', category: 'advertising', gdpr_classification: 'marketing', common_on: 'Bing Ads sites', risk_level: 'high', requires_consent: true },
    'MSFPC': { purpose: 'Microsoft personalized browsing', company: 'Microsoft', category: 'advertising', gdpr_classification: 'marketing', common_on: 'Microsoft News', risk_level: 'high', requires_consent: true },
    '_cltk': { purpose: 'Microsoft Clarity tracking token', company: 'Microsoft', category: 'analytics', gdpr_classification: 'statistics', common_on: 'SaaS sites', risk_level: 'medium', requires_consent: true },

    // === HUBSPOT ===
    '__hstc': { purpose: 'HubSpot main tracking cookie', company: 'HubSpot', category: 'analytics', gdpr_classification: 'statistics', common_on: 'B2B SaaS', risk_level: 'medium', requires_consent: true },
    'hubspotutk': { purpose: 'HubSpot visitor identity', company: 'HubSpot', category: 'analytics', gdpr_classification: 'statistics', common_on: 'B2B SaaS', risk_level: 'medium', requires_consent: true },
    '__hssrc': { purpose: 'HubSpot session restart marker', company: 'HubSpot', category: 'necessary', gdpr_classification: 'essential', common_on: 'HubSpot customers', risk_level: 'low', requires_consent: false },
    '__hssc': { purpose: 'HubSpot session monitor', company: 'HubSpot', category: 'analytics', gdpr_classification: 'statistics', common_on: 'HubSpot customers', risk_level: 'low', requires_consent: true },
    'messagesUtk': { purpose: 'HubSpot chat identity', company: 'HubSpot', category: 'functional', gdpr_classification: 'preferences', common_on: 'B2B SaaS', risk_level: 'low', requires_consent: true },

    // === SALESFORCE ===
    'oid': { purpose: 'Salesforce organization identifier', company: 'Salesforce', category: 'necessary', gdpr_classification: 'essential', common_on: 'Salesforce Properties', risk_level: 'low', requires_consent: false },
    'visitor_id': { purpose: 'Salesforce Pardot tracking', company: 'Salesforce', category: 'analytics', gdpr_classification: 'statistics', common_on: 'CRM/Sales sites', risk_level: 'medium', requires_consent: true },
    'pardot': { purpose: 'Pardot session identifier', company: 'Salesforce', category: 'necessary', gdpr_classification: 'essential', common_on: 'Salesforce properties', risk_level: 'low', requires_consent: false },

    // === SHOPIFY ===
    '_shopify_y': { purpose: 'Shopify analytics - browser record', company: 'Shopify', category: 'analytics', gdpr_classification: 'statistics', common_on: 'Shopify Stores', risk_level: 'medium', requires_consent: true },
    '_shopify_s': { purpose: 'Shopify analytics - session record', company: 'Shopify', category: 'analytics', gdpr_classification: 'statistics', common_on: 'Shopify Stores', risk_level: 'medium', requires_consent: true },
    'cart_sig': { purpose: 'Shopify secure cart signature', company: 'Shopify', category: 'necessary', gdpr_classification: 'essential', common_on: 'Shopify', risk_level: 'low', requires_consent: false },
    'secure_customer_sig': { purpose: 'Shopify customer authentication', company: 'Shopify', category: 'necessary', gdpr_classification: 'essential', common_on: 'Shopify', risk_level: 'low', requires_consent: false },
    '_y': { purpose: 'Shopify visitor analytics', company: 'Shopify', category: 'analytics', gdpr_classification: 'statistics', common_on: 'Shopify stores', risk_level: 'medium', requires_consent: true },

    // === STRIPE ===
    '__stripe_mid': { purpose: 'Stripe fraud detection - browser ID', company: 'Stripe', category: 'security', gdpr_classification: 'essential', common_on: 'Checkout pages', risk_level: 'low', requires_consent: false },
    '__stripe_sid': { purpose: 'Stripe fraud detection - session ID', company: 'Stripe', category: 'security', gdpr_classification: 'essential', common_on: 'Checkout pages', risk_level: 'low', requires_consent: false },

    // === CLOUDFLARE ===
    '_cfuvid': { purpose: 'Cloudflare rate limiting & WAF security', company: 'Cloudflare', category: 'security', gdpr_classification: 'essential', common_on: 'Global', risk_level: 'low', requires_consent: false },
    '__cf_bm': { purpose: 'Cloudflare Bot Management tracking', company: 'Cloudflare', category: 'security', gdpr_classification: 'essential', common_on: 'Global', risk_level: 'low', requires_consent: false },
    '__cfuid': { purpose: 'Cloudflare visitor identifier', company: 'Cloudflare', category: 'security', gdpr_classification: 'essential', common_on: 'Global', risk_level: 'low', requires_consent: false },

    // === INDUSTRY-SPECIFIC: HEALTHCARE ===
    'phi_session': { purpose: 'Protected Health Information session identifier', company: 'Generic Provider', category: 'necessary', gdpr_classification: 'essential', common_on: 'Patient Portals', risk_level: 'high', requires_consent: false },
    'hipaa_marker': { purpose: 'HIPAA compliance session marker', company: 'Healthcare Tech', category: 'necessary', gdpr_classification: 'essential', common_on: 'Medical Platforms', risk_level: 'medium', requires_consent: false },
    'patient_id': { purpose: 'Patient portal unique identifier', company: 'EHR System', category: 'necessary', gdpr_classification: 'essential', common_on: 'Healthcare portals', risk_level: 'high', requires_consent: false },

    // === INDUSTRY-SPECIFIC: FINANCE ===
    'sox_audit': { purpose: 'Financial audit trail identifier', company: 'Banking Platform', category: 'security', gdpr_classification: 'essential', common_on: 'Banking Apps', risk_level: 'medium', requires_consent: false },
    'fraud_score': { purpose: 'Real-time transaction fraud scoring', company: 'Payment Processor', category: 'security', gdpr_classification: 'essential', common_on: 'FinTech Apps', risk_level: 'high', requires_consent: false },
    'pci_token': { purpose: 'PCI-DSS compliant payment token', company: 'Generic Bank', category: 'necessary', gdpr_classification: 'essential', common_on: 'Payment systems', risk_level: 'low', requires_consent: false },

    // === ANALYTICS & PRODUCT ===
    'ajs_anonymous_id': { purpose: 'Segment anonymous identifier', company: 'Segment', category: 'analytics', gdpr_classification: 'statistics', common_on: 'SaaS', risk_level: 'medium', requires_consent: true },
    'ajs_user_id': { purpose: 'Segment user identifier', company: 'Segment', category: 'analytics', gdpr_classification: 'statistics', common_on: 'SaaS', risk_level: 'medium', requires_consent: true },
    'amplitude_id': { purpose: 'Amplitude analytics user id', company: 'Amplitude', category: 'analytics', gdpr_classification: 'statistics', common_on: 'Product analytics', risk_level: 'medium', requires_consent: true },
    'mp_': { purpose: 'Mixpanel unique identifier', company: 'Mixpanel', category: 'analytics', gdpr_classification: 'statistics', common_on: 'Product analytics', risk_level: 'medium', requires_consent: true },
    'optimizelyEndUserId': { purpose: 'Optimizely experiment user id', company: 'Optimizely', category: 'analytics', gdpr_classification: 'statistics', common_on: 'A/B testing', risk_level: 'medium', requires_consent: true },
    'mkto_trk': { purpose: 'Marketo lead tracking', company: 'Marketo', category: 'analytics', gdpr_classification: 'statistics', common_on: 'B2B marketing', risk_level: 'medium', requires_consent: true },
    '_gat_UA': { purpose: 'Google Analytics Universal throttle', company: 'Google', category: 'analytics', gdpr_classification: 'statistics', common_on: 'Global', risk_level: 'low', requires_consent: true },
    '_hjSessionUser_': { purpose: 'Hotjar unique user id', company: 'Hotjar', category: 'analytics', gdpr_classification: 'statistics', common_on: 'UX research', risk_level: 'medium', requires_consent: true },
    '_hjSession_': { purpose: 'Hotjar session recording id', company: 'Hotjar', category: 'analytics', gdpr_classification: 'statistics', common_on: 'UX research', risk_level: 'medium', requires_consent: true },
    '_hjIncludedInSessionSample': { purpose: 'Hotjar sampling flag', company: 'Hotjar', category: 'analytics', gdpr_classification: 'statistics', common_on: 'UX research', risk_level: 'low', requires_consent: true },
    '_hjAbsoluteSessionInProgress': { purpose: 'Hotjar session start marker', company: 'Hotjar', category: 'analytics', gdpr_classification: 'statistics', common_on: 'UX research', risk_level: 'low', requires_consent: true },
    'intercom-id': { purpose: 'Intercom user id', company: 'Intercom', category: 'functional', gdpr_classification: 'preferences', common_on: 'SaaS support', risk_level: 'low', requires_consent: true },
    'intercom-device-id': { purpose: 'Intercom device fingerprint', company: 'Intercom', category: 'functional', gdpr_classification: 'preferences', common_on: 'SaaS support', risk_level: 'medium', requires_consent: true },
    'intercom-session': { purpose: 'Intercom session identifier', company: 'Intercom', category: 'functional', gdpr_classification: 'preferences', common_on: 'SaaS support', risk_level: 'medium', requires_consent: true },
    'csrftoken': { purpose: 'Cross-site request forgery protection', company: 'Django', category: 'security', gdpr_classification: 'essential', common_on: 'Django apps', risk_level: 'low', requires_consent: false },
    '_csrf': { purpose: 'CSRF token', company: 'Various frameworks', category: 'security', gdpr_classification: 'essential', common_on: 'Secure forms', risk_level: 'low', requires_consent: false },

    // === SOCIAL / ADVERTISING NETWORKS ===
    '_pinterest_ct_ua': { purpose: 'Pinterest analytics', company: 'Pinterest', category: 'advertising', gdpr_classification: 'marketing', common_on: 'Retail', risk_level: 'high', requires_consent: true },
    '_pin_unauth': { purpose: 'Pinterest user analytics (unauthenticated)', company: 'Pinterest', category: 'advertising', gdpr_classification: 'marketing', common_on: 'Retail', risk_level: 'high', requires_consent: true },
    'guest_id': { purpose: 'Twitter guest identifier', company: 'Twitter', category: 'advertising', gdpr_classification: 'marketing', common_on: 'Twitter embeds', risk_level: 'high', requires_consent: true },
    'personalization_id': { purpose: 'Twitter personalization tracking', company: 'Twitter', category: 'advertising', gdpr_classification: 'marketing', common_on: 'Twitter embeds', risk_level: 'high', requires_consent: true },
    'ttwid': { purpose: 'TikTok visitor identifier', company: 'TikTok', category: 'advertising', gdpr_classification: 'marketing', common_on: 'TikTok embeds', risk_level: 'high', requires_consent: true },
    '_rdt_uuid': { purpose: 'Reddit advertising identifier', company: 'Reddit', category: 'advertising', gdpr_classification: 'marketing', common_on: 'Reddit ads', risk_level: 'high', requires_consent: true },
    'sc_at': { purpose: 'Snapchat advertising identifier', company: 'Snap Inc.', category: 'advertising', gdpr_classification: 'marketing', common_on: 'Snap ads', risk_level: 'high', requires_consent: true },
    'sp': { purpose: 'Spotify advertising identifier', company: 'Spotify', category: 'advertising', gdpr_classification: 'marketing', common_on: 'Spotify embeds', risk_level: 'high', requires_consent: true },
};

export const COOKIE_SIGNATURE_COUNT = Object.keys(COMPLETE_COOKIE_DATABASE).length;
export default COMPLETE_COOKIE_DATABASE;
