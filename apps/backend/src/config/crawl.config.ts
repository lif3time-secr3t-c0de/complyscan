/**
 * Crawl configuration for multi-page scanning.
 * Controls depth, page limits, and timeout behavior.
 */

export interface CrawlConfig {
    maxDepth: number;       // 0 = homepage only, 1 = homepage + linked, 2 = two levels deep
    maxPages: number;       // Hard cap: 1, 10, 100, or 1000
    pageTimeout: number;    // Per-page timeout ms (default 30000)
    totalTimeout: number;   // Total scan timeout ms (default 300000)
    sameOriginOnly: boolean;
}

export type DepthPreset = 'quick' | 'standard' | 'deep';

export const DEPTH_PRESETS: Record<DepthPreset, CrawlConfig> = {
    quick: {
        maxDepth: 0,
        maxPages: 1,
        pageTimeout: 30000,
        totalTimeout: 60000,
        sameOriginOnly: true,
    },
    standard: {
        maxDepth: 1,
        maxPages: 50,
        pageTimeout: 25000,
        totalTimeout: 180000,
        sameOriginOnly: true,
    },
    deep: {
        maxDepth: 2,
        maxPages: 500,
        pageTimeout: 20000,
        totalTimeout: 600000,
        sameOriginOnly: true,
    },
};

export type ScanFrequency = 'once' | 'daily' | 'weekly' | 'monthly';

export function frequencyToMs(freq: ScanFrequency): number {
    switch (freq) {
        case 'daily': return 24 * 60 * 60 * 1000;
        case 'weekly': return 7 * 24 * 60 * 60 * 1000;
        case 'monthly': return 30 * 24 * 60 * 60 * 1000;
        default: return 0;
    }
}

export function resolveDepthPreset(preset: DepthPreset | string): CrawlConfig {
    return DEPTH_PRESETS[preset as DepthPreset] || DEPTH_PRESETS.quick;
}
