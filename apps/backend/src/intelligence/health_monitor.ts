import pool from '../db';
import { scanQueue } from '../queue/scan.queue';
import { ResearchEngine } from './research_engine';

export interface SystemHealth {
    timestamp: Date;
    component: 'database' | 'queue' | 'scanner' | 'research' | 'memory' | 'cpu';
    status: 'healthy' | 'degraded' | 'critical';
    metric: number; // 0-100 scale or specific value
    message: string;
    suggestion?: string;
}

export interface PerformanceMetrics {
    scanTimes: {
        domain: string;
        duration: number;
        success: boolean;
        timestamp: Date;
    }[];
    errorRates: {
        component: string;
        errorCount: number;
        totalRequests: number;
        period: 'hour' | 'day' | 'week';
    }[];
    memoryUsage: {
        used: number;
        total: number;
        timestamp: Date;
    }[];
}

export class HealthMonitor {
    private static instance: HealthMonitor;
    private healthHistory: SystemHealth[] = [];
    private performanceMetrics: PerformanceMetrics = {
        scanTimes: [],
        errorRates: [],
        memoryUsage: []
    };
    private readonly MAX_HEALTH_HISTORY = 1000;

    private constructor() {
        this.startMonitoring();
    }

    public static getInstance(): HealthMonitor {
        if (!HealthMonitor.instance) {
            HealthMonitor.instance = new HealthMonitor();
        }
        return HealthMonitor.instance;
    }

    private startMonitoring(): void {
        // Monitor database connection health
        setInterval(() => this.checkDatabaseHealth(), 30000);
        
        // Monitor queue health
        setInterval(() => this.checkQueueHealth(), 15000);
        
        // Monitor memory usage
        setInterval(() => this.checkMemoryHealth(), 10000);
        
        // Monitor scan performance
        setInterval(() => this.analyzePerformance(), 60000);
        
        console.log('🏥 Health Monitor: Started monitoring system health');
    }

    private async checkDatabaseHealth(): Promise<void> {
        try {
            const startTime = Date.now();
            await pool.query('SELECT 1');
            const responseTime = Date.now() - startTime;
            
            const status = responseTime < 100 ? 'healthy' : responseTime < 500 ? 'degraded' : 'critical';
            
            this.recordHealth({
                timestamp: new Date(),
                component: 'database',
                status,
                metric: responseTime,
                message: `Database response time: ${responseTime}ms`,
                suggestion: status !== 'healthy' ? 'Check database connection pool and optimize queries' : undefined
            });
        } catch (error) {
            this.recordHealth({
                timestamp: new Date(),
                component: 'database',
                status: 'critical',
                metric: 0,
                message: `Database connection failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
                suggestion: 'Check database credentials and connection string'
            });
        }
    }

    private async checkQueueHealth(): Promise<void> {
        try {
            const queue = scanQueue;
            const counts = await queue.getJobCounts();
            
            const totalJobs = counts.waiting + counts.active + counts.completed + counts.failed + counts.delayed;
            const failureRate = counts.failed > 0 ? (counts.failed / totalJobs) * 100 : 0;
            
            const status = failureRate < 5 ? 'healthy' : failureRate < 20 ? 'degraded' : 'critical';
            
            this.recordHealth({
                timestamp: new Date(),
                component: 'queue',
                status,
                metric: failureRate,
                message: `Queue failure rate: ${failureRate.toFixed(2)}% (${counts.failed}/${totalJobs} jobs failed)`,
                suggestion: failureRate > 5 ? 'Investigate failed job patterns and optimize worker configuration' : undefined
            });
        } catch (error) {
            this.recordHealth({
                timestamp: new Date(),
                component: 'queue',
                status: 'critical',
                metric: 0,
                message: `Queue health check failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
                suggestion: 'Check Redis connection and queue configuration'
            });
        }
    }

    private checkMemoryHealth(): void {
        try {
            const memoryUsage = process.memoryUsage();
            const usedMB = Math.round(memoryUsage.heapUsed / 1024 / 1024);
            const totalMB = Math.round(memoryUsage.heapTotal / 1024 / 1024);
            const usagePercentage = (usedMB / totalMB) * 100;
            
            const status = usagePercentage < 70 ? 'healthy' : usagePercentage < 85 ? 'degraded' : 'critical';
            
            this.recordHealth({
                timestamp: new Date(),
                component: 'memory',
                status,
                metric: usagePercentage,
                message: `Memory usage: ${usedMB}MB/${totalMB}MB (${usagePercentage.toFixed(1)}%)`,
                suggestion: usagePercentage > 70 ? 'Consider optimizing memory usage or increasing Node.js memory limit' : undefined
            });
            
            // Store for performance analysis
            this.performanceMetrics.memoryUsage.push({
                used: usedMB,
                total: totalMB,
                timestamp: new Date()
            });
            
            // Auto-cleanup if memory usage is critical
            if (usagePercentage > 85) {
                this.cleanupMemory();
            }
        } catch (error) {
            console.error('Memory health check failed:', error);
        }
    }

    private async analyzePerformance(): Promise<void> {
        try {
            // Analyze recent scan times
            const result = await pool.query(
                "SELECT domain, duration_ms, status, created_at FROM scans WHERE created_at > NOW() - INTERVAL '1 hour' ORDER BY created_at DESC LIMIT 100"
            );
            const recentScans = result.rows;
            
            recentScans.forEach(scan => {
                this.performanceMetrics.scanTimes.push({
                    domain: scan.domain,
                    duration: scan.duration_ms,
                    success: scan.status === 'completed',
                    timestamp: new Date(scan.created_at)
                });
            });
            
            // Auto-optimize based on performance data
            this.autoOptimizePerformance();
            
        } catch (error) {
            console.error('Performance analysis failed:', error);
        }
    }

    private cleanupMemory(): void {
        try {
            // Clear old health history
            if (this.healthHistory.length > this.MAX_HEALTH_HISTORY) {
                this.healthHistory = this.healthHistory.slice(-this.MAX_HEALTH_HISTORY);
            }
            
            // Clear old performance metrics
            const oneHourAgo = new Date(Date.now() - 3600000);
            this.performanceMetrics.scanTimes = this.performanceMetrics.scanTimes.filter(
                metric => metric.timestamp > oneHourAgo
            );
            
            this.performanceMetrics.memoryUsage = this.performanceMetrics.memoryUsage.filter(
                metric => metric.timestamp > oneHourAgo
            );
            
            console.log('🧹 Memory cleanup completed');
            
        } catch (error) {
            console.error('Memory cleanup failed:', error);
        }
    }

    private autoOptimizePerformance(): void {
        // Analyze slow domains and suggest optimizations
        const slowScans = this.performanceMetrics.scanTimes
            .filter(scan => scan.duration > 30000 && scan.success) // >30s successful scans
            .slice(0, 10);
        
        if (slowScans.length > 0) {
            const slowDomains = [...new Set(slowScans.map(scan => scan.domain))];
            console.log(`⚡ Performance Alert: Slow scans detected for domains: ${slowDomains.join(', ')}`);
            
            // Could implement automatic timeout adjustments here
            // For now, just log the alert
        }
    }

    private recordHealth(health: SystemHealth): void {
        this.healthHistory.push(health);
        
        // Log critical issues
        if (health.status === 'critical') {
            console.error(`🚨 CRITICAL: ${health.component} - ${health.message}`);
            this.triggerAlert(health);
        } else if (health.status === 'degraded') {
            console.warn(`⚠️  DEGRADED: ${health.component} - ${health.message}`);
        }
    }

    private triggerAlert(health: SystemHealth): void {
        // Implement alert system (email, slack, etc.)
        // For now, just log to console
        console.error(`🔔 ALERT: ${health.component} is critical! ${health.suggestion || 'Please investigate immediately.'}`);
    }

    public getHealthStatus(): SystemHealth[] {
        return [...this.healthHistory].reverse().slice(0, 50); // Last 50 entries
    }

    public getPerformanceMetrics(): PerformanceMetrics {
        return {
            scanTimes: [...this.performanceMetrics.scanTimes],
            errorRates: [...this.performanceMetrics.errorRates],
            memoryUsage: [...this.performanceMetrics.memoryUsage]
        };
    }

    public async forceCleanup(): Promise<void> {
        console.log('🧹 Manual cleanup initiated');
        this.cleanupMemory();
        
        // Additional cleanup tasks can be added here
        try {
            const researchEngine = ResearchEngine.getInstance();
            await researchEngine.cleanupOldResearch();
        } catch (error) {
            console.error('Research engine cleanup failed:', error);
        }
    }
}