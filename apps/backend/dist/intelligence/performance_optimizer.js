"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PerformanceOptimizer = void 0;
const db_1 = __importDefault(require("../db"));
class PerformanceOptimizer {
    constructor() {
        this.domainProfiles = new Map();
        this.DEFAULT_TIMEOUT = 300000; // 5 minutes
        this.MIN_SCANS_FOR_OPTIMIZATION = 5;
        this.loadHistoricalData();
        this.startOptimizationCycle();
    }
    static getInstance() {
        if (!PerformanceOptimizer.instance) {
            PerformanceOptimizer.instance = new PerformanceOptimizer();
        }
        return PerformanceOptimizer.instance;
    }
    async loadHistoricalData() {
        try {
            const result = await db_1.default.query("SELECT domain, duration_ms, status FROM scans WHERE status IN ('completed', 'failed') AND created_at > NOW() - INTERVAL '7 days' LIMIT 1000");
            const historicalScans = result.rows;
            historicalScans.forEach(scan => {
                this.recordScanPerformance(scan.domain, scan.duration_ms || 0, scan.status === 'completed');
            });
            console.log(`📊 Performance Optimizer: Loaded ${historicalScans.length} historical scans`);
        }
        catch (error) {
            console.error('Failed to load historical scan data:', error);
        }
    }
    startOptimizationCycle() {
        // Analyze performance every hour
        setInterval(() => {
            this.analyzeAndOptimize();
        }, 3600000);
        console.log('⚡ Performance Optimizer: Started optimization cycle');
    }
    recordScanPerformance(domain, duration, success) {
        const domainPattern = this.extractDomainPattern(domain);
        if (!this.domainProfiles.has(domainPattern)) {
            this.domainProfiles.set(domainPattern, {
                domain: domainPattern,
                pattern: domainPattern,
                avgScanTime: duration,
                successRate: success ? 1 : 0,
                optimalTimeout: this.DEFAULT_TIMEOUT,
                recommendedConcurrency: 1,
                lastOptimized: new Date(),
                scanCount: 1
            });
            return;
        }
        const profile = this.domainProfiles.get(domainPattern);
        const totalTime = profile.avgScanTime * profile.scanCount + duration;
        const totalSuccess = profile.successRate * profile.scanCount + (success ? 1 : 0);
        profile.scanCount++;
        profile.avgScanTime = totalTime / profile.scanCount;
        profile.successRate = totalSuccess / profile.scanCount;
        // Auto-optimize if we have enough data
        if (profile.scanCount >= this.MIN_SCANS_FOR_OPTIMIZATION) {
            this.optimizeDomainProfile(profile);
        }
        this.domainProfiles.set(domainPattern, profile);
    }
    extractDomainPattern(domain) {
        // Extract domain pattern for grouping similar sites
        const cleanDomain = domain.replace(/^https?:\/\/|www\./g, '').split('/')[0];
        // Group by top-level domain patterns
        if (cleanDomain.includes('google'))
            return 'google';
        if (cleanDomain.includes('youtube'))
            return 'youtube';
        if (cleanDomain.includes('facebook'))
            return 'facebook';
        if (cleanDomain.includes('amazon'))
            return 'amazon';
        if (cleanDomain.includes('shopify'))
            return 'shopify';
        if (cleanDomain.includes('wordpress'))
            return 'wordpress';
        if (cleanDomain.includes('wix'))
            return 'wix';
        if (cleanDomain.includes('squarespace'))
            return 'squarespace';
        // Group by TLD for other sites
        const tld = cleanDomain.split('.').pop();
        if (['com', 'org', 'net', 'io', 'co'].includes(tld)) {
            return cleanDomain;
        }
        return cleanDomain;
    }
    optimizeDomainProfile(profile) {
        const { avgScanTime, successRate, scanCount } = profile;
        // Calculate optimal timeout (avg time + 50% buffer, min 30s, max 10min)
        const baseTimeout = avgScanTime * 1.5;
        const optimalTimeout = Math.max(30000, Math.min(600000, baseTimeout));
        // Calculate recommended concurrency based on success rate and scan time
        let recommendedConcurrency = 1;
        if (successRate > 0.9 && avgScanTime < 60000) {
            recommendedConcurrency = 3; // Fast, reliable sites
        }
        else if (successRate > 0.8 && avgScanTime < 120000) {
            recommendedConcurrency = 2; // Moderate sites
        }
        profile.optimalTimeout = optimalTimeout;
        profile.recommendedConcurrency = recommendedConcurrency;
        profile.lastOptimized = new Date();
        console.log(`⚡ Optimized ${profile.pattern}: ${avgScanTime}ms avg, ${(successRate * 100).toFixed(1)}% success → ${optimalTimeout}ms timeout`);
    }
    async analyzeAndOptimize() {
        try {
            console.log('📈 Analyzing performance patterns...');
            // Get recent scan data for analysis
            const scanResult = await db_1.default.query("SELECT domain, duration_ms, status FROM scans WHERE created_at > NOW() - INTERVAL '24 hours' LIMIT 500");
            const recentScans = scanResult.rows;
            // Update profiles with recent data
            recentScans.forEach(scan => {
                if (scan.duration_ms && scan.status) {
                    this.recordScanPerformance(scan.domain, scan.duration_ms, scan.status === 'completed');
                }
            });
            // Generate performance recommendations
            const recommendations = this.generateRecommendations();
            if (recommendations.length > 0) {
                console.log('💡 Performance recommendations:');
                recommendations.forEach(rec => {
                    console.log(`   • ${rec.domain}: ${rec.currentTimeout}ms → ${rec.recommendedTimeout}ms (${rec.reason})`);
                });
            }
            // Save optimized profiles to database for persistence
            await this.saveOptimizedProfiles();
        }
        catch (error) {
            console.error('Performance analysis failed:', error);
        }
    }
    generateRecommendations() {
        const recommendations = [];
        this.domainProfiles.forEach(profile => {
            if (profile.scanCount >= this.MIN_SCANS_FOR_OPTIMIZATION) {
                const currentTimeout = this.DEFAULT_TIMEOUT;
                const recommendedTimeout = profile.optimalTimeout;
                if (Math.abs(currentTimeout - recommendedTimeout) > 30000) { // >30s difference
                    recommendations.push({
                        domain: profile.pattern,
                        currentTimeout,
                        recommendedTimeout,
                        reason: `Avg scan time: ${profile.avgScanTime}ms, Success: ${(profile.successRate * 100).toFixed(1)}%`,
                        confidence: Math.min(1, profile.scanCount / 20) // More scans = higher confidence
                    });
                }
            }
        });
        return recommendations;
    }
    getOptimalTimeout(domain) {
        const pattern = this.extractDomainPattern(domain);
        const profile = this.domainProfiles.get(pattern);
        if (profile && profile.scanCount >= this.MIN_SCANS_FOR_OPTIMIZATION) {
            return profile.optimalTimeout;
        }
        return this.DEFAULT_TIMEOUT;
    }
    getRecommendedConcurrency(domain) {
        const pattern = this.extractDomainPattern(domain);
        const profile = this.domainProfiles.get(pattern);
        if (profile && profile.scanCount >= this.MIN_SCANS_FOR_OPTIMIZATION) {
            return profile.recommendedConcurrency;
        }
        return 1;
    }
    getDomainProfile(domain) {
        const pattern = this.extractDomainPattern(domain);
        return this.domainProfiles.get(pattern) || null;
    }
    getAllProfiles() {
        return Array.from(this.domainProfiles.values())
            .sort((a, b) => b.scanCount - a.scanCount);
    }
    async saveOptimizedProfiles() {
        try {
            // Here you could save optimized profiles to a database table
            // for persistence across server restarts
            // 
            // Example: await db('performance_profiles').insert(profilesArray).onConflict('pattern').merge();
            console.log(`💾 Performance profiles updated: ${this.domainProfiles.size} domains optimized`);
        }
        catch (error) {
            console.error('Failed to save performance profiles:', error);
        }
    }
    async resetProfiles() {
        this.domainProfiles.clear();
        await this.loadHistoricalData();
        console.log('🔄 Performance profiles reset');
    }
}
exports.PerformanceOptimizer = PerformanceOptimizer;
