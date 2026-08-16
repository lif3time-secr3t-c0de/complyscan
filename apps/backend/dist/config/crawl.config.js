"use strict";
/**
 * Crawl configuration for multi-page scanning.
 * Controls depth, page limits, and timeout behavior.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEPTH_PRESETS = void 0;
exports.frequencyToMs = frequencyToMs;
exports.resolveDepthPreset = resolveDepthPreset;
exports.DEPTH_PRESETS = {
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
function frequencyToMs(freq) {
    switch (freq) {
        case 'daily': return 24 * 60 * 60 * 1000;
        case 'weekly': return 7 * 24 * 60 * 60 * 1000;
        case 'monthly': return 30 * 24 * 60 * 60 * 1000;
        default: return 0;
    }
}
function resolveDepthPreset(preset) {
    return exports.DEPTH_PRESETS[preset] || exports.DEPTH_PRESETS.quick;
}
