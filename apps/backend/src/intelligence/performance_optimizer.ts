import pool from '../db';

export interface DomainPerformanceProfile {
    domain: string;
    pattern: string; // e.g., 'google', 'shopify', 'wordpress'
    avgScanTime: number;
    successRate: number;
    optimalTimeout: number;
    recommendedConcurrency: number;
    lastOptimized: Date;
    scanCount: number;
}

export interface PerformanceRecommendation {
    domain: string;
    currentTimeout: number;
    recommendedTimeout: number;
    reason: string;
    confidence: number;
}

export class PerformanceOptimizer {
    private static instance: PerformanceOptimizer;
    private domainProfiles: Map<string, DomainPerformanceProfile> = new Map();
    private readonly DEFAULT_TIMEOUT = 300000; // 5 minutes
    private readonly MIN_SCANS_FOR_OPTIMIZATION = 5;

    private constructor() {
        this.loadHistoricalData();
        this.startOptimizationCycle();
    }

    public static getInstance(): PerformanceOptimizer {
        if (!PerformanceOptimizer.instance) {
            PerformanceOptimizer.instance = new PerformanceOptimizer();
        }
        return PerformanceOptimizer.instance;
    }

    private async loadHistoricalData(): Promise<void> {
        try {
            const result = await pool.query(
                "SELECT domain, duration_ms, status FROM scans WHERE status IN ('completed', 'failed') AND created_at > NOW() - INTERVAL '7 days' LIMIT 1000"
            );
            const historicalScans = result.rows;

            historicalScans.forEach(scan => {
                this.recordScanPerformance(
                    scan.domain,
                    scan.duration_ms || 0,
                    scan.status === 'completed'
                );
            });

            console.log(`📊 Performance Optimizer: Loaded ${historicalScans.length} historical scans`);
        } catch (error) {
            console.error('Failed to load historical scan data:', error);
        }
    }

    private startOptimizationCycle(): void {
        // Analyze performance every hour
        setInterval(() => {
            this.analyzeAndOptimize();
        }, 3600000);

        console.log('⚡ Performance Optimizer: Started optimization cycle');
    }

    public recordScanPerformance(domain: string, duration: number, success: boolean): void {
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

        const profile = this.domainProfiles.get(domainPattern)!;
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

    private extractDomainPattern(domain: string): string {
        // Extract domain pattern for grouping similar sites
        const cleanDomain = domain.replace(/^https?:\/\/|www\./g, '').split('/')[0];
        
        // Group by top-level domain patterns
        if (cleanDomain.includes('google')) return 'google';
        if (cleanDomain.includes('youtube')) return 'youtube';
        if (cleanDomain.includes('facebook')) return 'facebook';
        if (cleanDomain.includes('amazon')) return 'amazon';
        if (cleanDomain.includes('shopify')) return 'shopify';
        if (cleanDomain.includes('wordpress')) return 'wordpress';
        if (cleanDomain.includes('wix')) return 'wix';
        if (cleanDomain.includes('squarespace')) return 'squarespace';
        
        // Group by TLD for other sites
        const tld = cleanDomain.split('.').pop();
        if (['com', 'org', 'net', 'io', 'co'].includes(tld!)) {
            return cleanDomain;
        }
        
        return cleanDomain;
    }

    private optimizeDomainProfile(profile: DomainPerformanceProfile): void {
        const { avgScanTime, successRate, scanCount } = profile;
        
        // Calculate optimal timeout (avg time + 50% buffer, min 30s, max 10min)
        const baseTimeout = avgScanTime * 1.5;
        const optimalTimeout = Math.max(30000, Math.min(600000, baseTimeout));
        
        // Calculate recommended concurrency based on success rate and scan time
        let recommendedConcurrency = 1;
        if (successRate > 0.9 && avgScanTime < 60000) {
            recommendedConcurrency = 3; // Fast, reliable sites
        } else if (successRate > 0.8 && avgScanTime < 120000) {
            recommendedConcurrency = 2; // Moderate sites
        }
        
        profile.optimalTimeout = optimalTimeout;
        profile.recommendedConcurrency = recommendedConcurrency;
        profile.lastOptimized = new Date();
        
        console.log(`⚡ Optimized ${profile.pattern}: ${avgScanTime}ms avg, ${(successRate * 100).toFixed(1)}% success → ${optimalTimeout}ms timeout`);
    }

    private async analyzeAndOptimize(): Promise<void> {
        try {
            console.log('📈 Analyzing performance patterns...');
            
            // Get recent scan data for analysis
            const scanResult = await pool.query(
                "SELECT domain, duration_ms, status FROM scans WHERE created_at > NOW() - INTERVAL '24 hours' LIMIT 500"
            );
            const recentScans = scanResult.rows;

            // Update profiles with recent data
            recentScans.forEach(scan => {
                if (scan.duration_ms && scan.status) {
                    this.recordScanPerformance(
                        scan.domain,
                        scan.duration_ms,
                        scan.status === 'completed'
                    );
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
            
        } catch (error) {
            console.error('Performance analysis failed:', error);
        }
    }

    private generateRecommendations(): PerformanceRecommendation[] {
        const recommendations: PerformanceRecommendation[] = [];
        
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

    public getOptimalTimeout(domain: string): number {
        const pattern = this.extractDomainPattern(domain);
        const profile = this.domainProfiles.get(pattern);
        
        if (profile && profile.scanCount >= this.MIN_SCANS_FOR_OPTIMIZATION) {
            return profile.optimalTimeout;
        }
        
        return this.DEFAULT_TIMEOUT;
    }

    public getRecommendedConcurrency(domain: string): number {
        const pattern = this.extractDomainPattern(domain);
        const profile = this.domainProfiles.get(pattern);
        
        if (profile && profile.scanCount >= this.MIN_SCANS_FOR_OPTIMIZATION) {
            return profile.recommendedConcurrency;
        }
        
        return 1;
    }

    public getDomainProfile(domain: string): DomainPerformanceProfile | null {
        const pattern = this.extractDomainPattern(domain);
        return this.domainProfiles.get(pattern) || null;
    }

    public getAllProfiles(): DomainPerformanceProfile[] {
        return Array.from(this.domainProfiles.values())
            .sort((a, b) => b.scanCount - a.scanCount);
    }

    private async saveOptimizedProfiles(): Promise<void> {
        try {
            // Here you could save optimized profiles to a database table
            // for persistence across server restarts
            // 
            // Example: await db('performance_profiles').insert(profilesArray).onConflict('pattern').merge();
            
            console.log(`💾 Performance profiles updated: ${this.domainProfiles.size} domains optimized`);
            
        } catch (error) {
            console.error('Failed to save performance profiles:', error);
        }
    }

    public async resetProfiles(): Promise<void> {
        this.domainProfiles.clear();
        await this.loadHistoricalData();
        console.log('🔄 Performance profiles reset');
    }
}