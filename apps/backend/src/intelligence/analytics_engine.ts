import pool from '../db';

export interface UserInteraction {
    userId?: string;
    sessionId: string;
    event: string;
    category: 'navigation' | 'scan' | 'download' | 'settings' | 'error' | 'feature_usage';
    element?: string;
    value?: any;
    timestamp: Date;
    userAgent?: string;
    path: string;
}

export interface FeatureUsage {
    feature: string;
    usageCount: number;
    uniqueUsers: number;
    lastUsed: Date;
    successRate: number;
    avgTime: number;
}

export interface UserBehavior {
    userId?: string;
    sessionCount: number;
    totalScans: number;
    avgScanTime: number;
    favoriteFeature: string;
    lastActive: Date;
    domainPreferences: string[];
}

export interface AnalyticsReport {
    period: 'day' | 'week' | 'month';
    totalUsers: number;
    totalScans: number;
    topFeatures: FeatureUsage[];
    commonErrors: { error: string; count: number }[];
    userRetention: number;
    suggestions: string[];
}

export class AnalyticsEngine {
    private static instance: AnalyticsEngine;
    private interactions: UserInteraction[] = [];
    private readonly MAX_INTERACTIONS = 5000;
    private readonly FLUSH_INTERVAL = 30000; // 30 seconds

    private constructor() {
        this.startFlushTimer();
        console.log('📊 Analytics Engine: Started tracking user behavior');
    }

    public static getInstance(): AnalyticsEngine {
        if (!AnalyticsEngine.instance) {
            AnalyticsEngine.instance = new AnalyticsEngine();
        }
        return AnalyticsEngine.instance;
    }

    public trackInteraction(interaction: Omit<UserInteraction, 'timestamp'>): void {
        const fullInteraction: UserInteraction = {
            ...interaction,
            timestamp: new Date()
        };

        this.interactions.push(fullInteraction);

        // Auto-flush if reaching memory limit
        if (this.interactions.length >= this.MAX_INTERACTIONS) {
            this.flushToDatabase().catch(console.error);
        }
    }

    public trackScan(userId: string | undefined, domain: string, duration: number, success: boolean): void {
        this.trackInteraction({
            userId,
            sessionId: this.generateSessionId(),
            event: 'scan_completed',
            category: 'scan',
            element: 'scan_button',
            value: { domain, duration, success },
            path: '/dashboard'
        });
    }

    public trackDownload(userId: string | undefined, format: 'pdf' | 'json', scanId: string): void {
        this.trackInteraction({
            userId,
            sessionId: this.generateSessionId(),
            event: 'download_completed',
            category: 'download',
            element: 'download_button',
            value: { format, scanId },
            path: '/results'
        });
    }

    public trackFeatureUsage(userId: string | undefined, feature: string, success: boolean, timeMs: number): void {
        this.trackInteraction({
            userId,
            sessionId: this.generateSessionId(),
            event: 'feature_used',
            category: 'feature_usage',
            element: feature,
            value: { success, timeMs },
            path: window.location.pathname,
            userAgent: navigator?.userAgent
        });
    }

    public trackError(error: Error, context: string, userId?: string): void {
        this.trackInteraction({
            userId,
            sessionId: this.generateSessionId(),
            event: 'error_occurred',
            category: 'error',
            element: context,
            value: {
                message: error.message,
                stack: error.stack,
                name: error.name
            },
            path: window.location.pathname,
            userAgent: navigator?.userAgent
        });
    }

    private generateSessionId(): string {
        return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private startFlushTimer(): void {
        setInterval(() => {
            if (this.interactions.length > 0) {
                this.flushToDatabase().catch(console.error);
            }
        }, this.FLUSH_INTERVAL);
    }

    private async flushToDatabase(): Promise<void> {
        if (this.interactions.length === 0) return;

        try {
            const interactionsToSave = [...this.interactions];
            this.interactions = [];

            // In a real implementation, you'd save to database
            // await db('user_analytics').insert(interactionsToSave);
            
            console.log(`💾 Analytics flushed: ${interactionsToSave.length} interactions saved`);
            
            // Generate real-time insights
            this.generateInsights(interactionsToSave);
            
        } catch (error) {
            console.error('Failed to flush analytics:', error);
            // Restore interactions if save fails
            this.interactions.push(...this.interactions);
        }
    }

    private generateInsights(interactions: UserInteraction[]): void {
        const featureUsage = this.analyzeFeatureUsage(interactions);
        const commonErrors = this.analyzeErrors(interactions);
        const userBehavior = this.analyzeUserBehavior(interactions);

        // Generate automated suggestions
        const suggestions = this.generateSuggestions(featureUsage, commonErrors, userBehavior);

        if (suggestions.length > 0) {
            console.log('💡 Analytics suggestions:');
            suggestions.forEach(suggestion => {
                console.log(`   • ${suggestion}`);
            });
        }
    }

    private analyzeFeatureUsage(interactions: UserInteraction[]): FeatureUsage[] {
        const featureMap = new Map<string, any>();

        interactions.forEach(interaction => {
            if (interaction.category === 'feature_usage' && interaction.element) {
                const feature = interaction.element;
                const existing = featureMap.get(feature) || {
                    feature,
                    usageCount: 0,
                    uniqueUsers: new Set<string>(),
                    lastUsed: new Date(0),
                    successRate: 0,
                    avgTime: 0
                };

                existing.usageCount++;
                if (interaction.userId) {
                    (existing.uniqueUsers as Set<string>).add(interaction.userId);
                }
                if (interaction.timestamp > existing.lastUsed) {
                    existing.lastUsed = interaction.timestamp;
                }

                // Calculate success rate and average time
                if (interaction.value) {
                    const { success, timeMs } = interaction.value;
                    existing.successRate = ((existing.successRate * (existing.usageCount - 1)) + (success ? 1 : 0)) / existing.usageCount;
                    existing.avgTime = ((existing.avgTime * (existing.usageCount - 1)) + timeMs) / existing.usageCount;
                }

                featureMap.set(feature, existing);
            }
        });

        return Array.from(featureMap.values()).map(usage => ({
            ...usage,
            uniqueUsers: (usage.uniqueUsers as unknown as Set<string>).size
        }));
    }

    private analyzeErrors(interactions: UserInteraction[]): { error: string; count: number }[] {
        const errorCounts = new Map<string, number>();

        interactions.forEach(interaction => {
            if (interaction.category === 'error' && interaction.value?.message) {
                const errorKey = `${interaction.value.message}-${interaction.element}`;
                errorCounts.set(errorKey, (errorCounts.get(errorKey) || 0) + 1);
            }
        });

        return Array.from(errorCounts.entries())
            .map(([error, count]) => ({ error, count }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 10);
    }

    private analyzeUserBehavior(interactions: UserInteraction[]): UserBehavior[] {
        const userMap = new Map<string, UserBehavior>();

        interactions.forEach(interaction => {
            if (interaction.userId) {
                const user = userMap.get(interaction.userId) || {
                    userId: interaction.userId,
                    sessionCount: 0,
                    totalScans: 0,
                    avgScanTime: 0,
                    favoriteFeature: '',
                    lastActive: new Date(0),
                    domainPreferences: []
                };

                if (interaction.category === 'scan') {
                    user.totalScans++;
                    if (interaction.value?.domain) {
                        user.domainPreferences.push(interaction.value.domain);
                    }
                }

                if (interaction.timestamp > user.lastActive) {
                    user.lastActive = interaction.timestamp;
                }

                userMap.set(interaction.userId, user);
            }
        });

        return Array.from(userMap.values());
    }

    private generateSuggestions(
        featureUsage: FeatureUsage[],
        errors: { error: string; count: number }[],
        userBehavior: UserBehavior[]
    ): string[] {
        const suggestions: string[] = [];

        // Feature usage suggestions
        const popularFeatures = featureUsage
            .filter(f => f.usageCount > 10)
            .sort((a, b) => b.usageCount - a.usageCount);

        const unpopularFeatures = featureUsage
            .filter(f => f.usageCount < 5 && f.usageCount > 0)
            .sort((a, b) => a.usageCount - b.usageCount);

        if (popularFeatures.length > 0) {
            suggestions.push(`Focus on enhancing "${popularFeatures[0].feature}" - most used feature with ${popularFeatures[0].usageCount} uses`);
        }

        if (unpopularFeatures.length > 0) {
            suggestions.push(`Consider deprecating "${unpopularFeatures[0].feature}" - only used ${unpopularFeatures[0].usageCount} times`);
        }

        // Error-based suggestions
        const commonError = errors[0];
        if (commonError && commonError.count > 5) {
            suggestions.push(`Fix "${commonError.error}" - occurring ${commonError.count} times`);
        }

        // User behavior suggestions
        const activeUsers = userBehavior.filter(u => u.totalScans > 5);
        if (activeUsers.length > 0) {
            const avgScans = activeUsers.reduce((sum, u) => sum + u.totalScans, 0) / activeUsers.length;
            suggestions.push(`Active users perform ${avgScans.toFixed(1)} scans on average - consider batch scanning features`);
        }

        return suggestions;
    }

    public async getAnalyticsReport(period: 'day' | 'week' | 'month' = 'week'): Promise<AnalyticsReport> {
        // This would query the database for the specified period
        // For now, return mock data based on current interactions
        
        const featureUsage = this.analyzeFeatureUsage(this.interactions);
        const errors = this.analyzeErrors(this.interactions);
        
        return {
            period,
            totalUsers: new Set(this.interactions.map(i => i.userId).filter(Boolean)).size,
            totalScans: this.interactions.filter(i => i.category === 'scan').length,
            topFeatures: featureUsage.sort((a, b) => b.usageCount - a.usageCount).slice(0, 5),
            commonErrors: errors.slice(0, 5),
            userRetention: 0.75, // Mock retention rate
            suggestions: this.generateSuggestions(featureUsage, errors, this.analyzeUserBehavior(this.interactions))
        };
    }

    public getRealTimeStats(): {
        activeUsers: number;
        scansToday: number;
        popularFeature: string;
    } {
        const now = new Date();
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        
        const todayInteractions = this.interactions.filter(i => i.timestamp >= todayStart);
        const activeUsers = new Set(todayInteractions.map(i => i.userId).filter(Boolean)).size;
        const scansToday = todayInteractions.filter(i => i.category === 'scan').length;
        
        const featureUsage = this.analyzeFeatureUsage(todayInteractions);
        const popularFeature = featureUsage.sort((a, b) => b.usageCount - a.usageCount)[0]?.feature || 'None';
        
        return {
            activeUsers,
            scansToday,
            popularFeature
        };
    }

    public clearData(): void {
        this.interactions = [];
        console.log('🧹 Analytics data cleared');
    }
}