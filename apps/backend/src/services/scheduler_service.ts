/**
 * SchedulerService
 * 
 * Handles recurring scan scheduling. On server startup, loads all enabled
 * scheduled scans and sets up periodic checking to trigger scans when due.
 */

import pool from '../db';
import { logger } from '../utils/logger';
import { ScanRepository } from '../data/scan_repo';
import { CrawlerService } from '../services/crawler_service';
import { ScanFrequency, frequencyToMs, CrawlConfig, DEPTH_PRESETS } from '../config/crawl.config';

export interface ScheduledScan {
    id: string;
    user_id: string;
    target_url: string;
    crawl_depth: number;
    max_pages: number;
    crawl_frequency: ScanFrequency;
    next_run_at: Date;
    last_run_at: Date | null;
    enabled: boolean;
    created_at: Date;
}

export class SchedulerService {
    private intervalId: ReturnType<typeof setInterval> | null = null;
    private scanRepo: ScanRepository;
    private crawler: CrawlerService;
    private useInMemory: boolean;
    private checkIntervalMs = 60000; // Check every 60 seconds

    constructor(scanRepo: ScanRepository, crawler: CrawlerService) {
        this.scanRepo = scanRepo;
        this.crawler = crawler;
        this.useInMemory = process.env.SKIP_DB === 'true';
    }

    async start(): Promise<void> {
        logger.info('Scheduler service starting');
        this.intervalId = setInterval(() => this.checkAndRunDueScans(), this.checkIntervalMs);
        // Run once immediately
        await this.checkAndRunDueScans();
    }

    stop(): void {
        if (this.intervalId) {
            clearInterval(this.intervalId);
            this.intervalId = null;
        }
        logger.info('Scheduler service stopped');
    }

    private async checkAndRunDueScans(): Promise<void> {
        try {
            if (this.useInMemory) return;

            const result = await pool.query(`
                SELECT * FROM scheduled_scans 
                WHERE enabled = true AND next_run_at <= NOW()
                ORDER BY next_run_at ASC
                LIMIT 10
            `);

            for (const scheduled of result.rows) {
                await this.triggerScheduledScan(scheduled);
            }
        } catch (error) {
            logger.warn({ err: error }, 'Scheduler check failed');
        }
    }

    private async triggerScheduledScan(scheduled: ScheduledScan): Promise<void> {
        try {
            const crawlConfig: CrawlConfig = {
                ...DEPTH_PRESETS.quick,
                maxDepth: scheduled.crawl_depth,
                maxPages: scheduled.max_pages,
            };

            // Create scan record
            const scanRecord = await this.scanRepo.create(
                scheduled.target_url,
                scheduled.user_id,
                undefined,
                { crawlDepth: scheduled.crawl_depth, maxPages: scheduled.max_pages, crawlFrequency: scheduled.crawl_frequency }
            );

            // Enqueue scan
            await this.crawler.enqueue(scheduled.target_url, scanRecord.id, scheduled.user_id, crawlConfig);

            // Calculate next run time
            const intervalMs = frequencyToMs(scheduled.crawl_frequency);
            const nextRun = new Date(Date.now() + intervalMs);

            // Update scheduled scan
            await pool.query(`
                UPDATE scheduled_scans 
                SET last_run_at = NOW(), next_run_at = $2 
                WHERE id = $1
            `, [scheduled.id, nextRun]);

            logger.info({
                scheduledScanId: scheduled.id,
                scanId: scanRecord.id,
                url: scheduled.target_url,
                nextRun: nextRun.toISOString(),
            }, 'Scheduled scan triggered');
        } catch (error) {
            logger.error({ err: error, scheduledScanId: scheduled.id }, 'Failed to trigger scheduled scan');
        }
    }

    async createScheduledScan(params: {
        userId: string;
        targetUrl: string;
        crawlDepth: number;
        maxPages: number;
        frequency: ScanFrequency;
    }): Promise<ScheduledScan> {
        const intervalMs = frequencyToMs(params.frequency);
        const nextRun = new Date(Date.now() + intervalMs);

        if (this.useInMemory) {
            return {
                id: crypto.randomUUID(),
                user_id: params.userId,
                target_url: params.targetUrl,
                crawl_depth: params.crawlDepth,
                max_pages: params.maxPages,
                crawl_frequency: params.frequency,
                next_run_at: nextRun,
                last_run_at: null,
                enabled: true,
                created_at: new Date(),
            };
        }

        const result = await pool.query(`
            INSERT INTO scheduled_scans (user_id, target_url, crawl_depth, max_pages, crawl_frequency, next_run_at)
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING *
        `, [params.userId, params.targetUrl, params.crawlDepth, params.maxPages, params.frequency, nextRun]);

        return result.rows[0];
    }

    async listScheduledScans(userId: string): Promise<ScheduledScan[]> {
        if (this.useInMemory) return [];

        const result = await pool.query(`
            SELECT * FROM scheduled_scans 
            WHERE user_id = $1 
            ORDER BY created_at DESC
        `, [userId]);

        return result.rows;
    }

    async deleteScheduledScan(id: string): Promise<void> {
        if (this.useInMemory) return;
        await pool.query('DELETE FROM scheduled_scans WHERE id = $1', [id]);
    }

    async toggleScheduledScan(id: string, enabled: boolean): Promise<void> {
        if (this.useInMemory) return;
        await pool.query('UPDATE scheduled_scans SET enabled = $2 WHERE id = $1', [id, enabled]);
    }
}
