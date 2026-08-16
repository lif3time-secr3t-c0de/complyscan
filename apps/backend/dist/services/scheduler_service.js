"use strict";
/**
 * SchedulerService
 *
 * Handles recurring scan scheduling. On server startup, loads all enabled
 * scheduled scans and sets up periodic checking to trigger scans when due.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SchedulerService = void 0;
const db_1 = __importDefault(require("../db"));
const logger_1 = require("../utils/logger");
const crawl_config_1 = require("../config/crawl.config");
class SchedulerService {
    constructor(scanRepo, crawler) {
        this.intervalId = null;
        this.checkIntervalMs = 60000; // Check every 60 seconds
        this.scanRepo = scanRepo;
        this.crawler = crawler;
        this.useInMemory = process.env.SKIP_DB === 'true';
    }
    async start() {
        logger_1.logger.info('Scheduler service starting');
        this.intervalId = setInterval(() => this.checkAndRunDueScans(), this.checkIntervalMs);
        // Run once immediately
        await this.checkAndRunDueScans();
    }
    stop() {
        if (this.intervalId) {
            clearInterval(this.intervalId);
            this.intervalId = null;
        }
        logger_1.logger.info('Scheduler service stopped');
    }
    async checkAndRunDueScans() {
        try {
            if (this.useInMemory)
                return;
            const result = await db_1.default.query(`
                SELECT * FROM scheduled_scans 
                WHERE enabled = true AND next_run_at <= NOW()
                ORDER BY next_run_at ASC
                LIMIT 10
            `);
            for (const scheduled of result.rows) {
                await this.triggerScheduledScan(scheduled);
            }
        }
        catch (error) {
            logger_1.logger.warn({ err: error }, 'Scheduler check failed');
        }
    }
    async triggerScheduledScan(scheduled) {
        try {
            const crawlConfig = {
                ...crawl_config_1.DEPTH_PRESETS.quick,
                maxDepth: scheduled.crawl_depth,
                maxPages: scheduled.max_pages,
            };
            // Create scan record
            const scanRecord = await this.scanRepo.create(scheduled.target_url, scheduled.user_id, undefined, { crawlDepth: scheduled.crawl_depth, maxPages: scheduled.max_pages, crawlFrequency: scheduled.crawl_frequency });
            // Enqueue scan
            await this.crawler.enqueue(scheduled.target_url, scanRecord.id, scheduled.user_id, crawlConfig);
            // Calculate next run time
            const intervalMs = (0, crawl_config_1.frequencyToMs)(scheduled.crawl_frequency);
            const nextRun = new Date(Date.now() + intervalMs);
            // Update scheduled scan
            await db_1.default.query(`
                UPDATE scheduled_scans 
                SET last_run_at = NOW(), next_run_at = $2 
                WHERE id = $1
            `, [scheduled.id, nextRun]);
            logger_1.logger.info({
                scheduledScanId: scheduled.id,
                scanId: scanRecord.id,
                url: scheduled.target_url,
                nextRun: nextRun.toISOString(),
            }, 'Scheduled scan triggered');
        }
        catch (error) {
            logger_1.logger.error({ err: error, scheduledScanId: scheduled.id }, 'Failed to trigger scheduled scan');
        }
    }
    async createScheduledScan(params) {
        const intervalMs = (0, crawl_config_1.frequencyToMs)(params.frequency);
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
        const result = await db_1.default.query(`
            INSERT INTO scheduled_scans (user_id, target_url, crawl_depth, max_pages, crawl_frequency, next_run_at)
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING *
        `, [params.userId, params.targetUrl, params.crawlDepth, params.maxPages, params.frequency, nextRun]);
        return result.rows[0];
    }
    async listScheduledScans(userId) {
        if (this.useInMemory)
            return [];
        const result = await db_1.default.query(`
            SELECT * FROM scheduled_scans 
            WHERE user_id = $1 
            ORDER BY created_at DESC
        `, [userId]);
        return result.rows;
    }
    async deleteScheduledScan(id) {
        if (this.useInMemory)
            return;
        await db_1.default.query('DELETE FROM scheduled_scans WHERE id = $1', [id]);
    }
    async toggleScheduledScan(id, enabled) {
        if (this.useInMemory)
            return;
        await db_1.default.query('UPDATE scheduled_scans SET enabled = $2 WHERE id = $1', [id, enabled]);
    }
}
exports.SchedulerService = SchedulerService;
