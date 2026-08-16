import pool from '../db';
import { ScanResult } from '../services/crawler_service';
import { ComplianceReport } from '../services/analyzer_service';
import { logger } from '../utils/logger';
import { COMPLETE_COOKIE_DATABASE } from '../intelligence/cookie_database_COMPLETE';

interface InMemoryScan {
    id: string;
    target_url: string;
    status: string;
    risk_score: number | null;
    findings: any;
    session_id: string | null;
    queue_job_id: string | null;
    scan_duration: number | null;
    crawl_depth: number;
    max_pages: number;
    pages_visited: number;
    crawl_frequency: string;
    next_scan_at: Date | null;
    created_at: Date;
}

export interface ScanRecord {
    id: string;
    user_id: string | null; // Can be null for free public scans
    target_url: string;
    status: 'queued' | 'processing' | 'completed' | 'failed';
    risk_score: number;
    findings: any;
    session_id?: string;
    queue_job_id?: string | null;
    scan_duration?: number;
    crawl_depth?: number;
    max_pages?: number;
    pages_visited?: number;
    crawl_frequency?: string;
    next_scan_at?: Date | null;
    created_at: Date;
}

export class ScanRepository {
    private inMemoryScans: Map<string, InMemoryScan> = new Map();
    private useInMemory: boolean = false;

    constructor() {
        // Check if we should use in-memory mode (when SKIP_DB=true or DB unavailable)
        this.useInMemory = process.env.SKIP_DB === 'true';
    }

    async runMigrations() {
        if (this.useInMemory) {
            console.log('Running in in-memory mode (no database)');
            return;
        }
        
        const setupScans = `
            CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

            CREATE TABLE IF NOT EXISTS scans (
                id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
                target_url TEXT NOT NULL,
                status VARCHAR(50) NOT NULL DEFAULT 'queued',
                risk_score INTEGER,
                findings JSONB,
                session_id VARCHAR(255),
                queue_job_id VARCHAR(255),
                scan_duration INTEGER,
                created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
            );

            CREATE INDEX IF NOT EXISTS idx_scans_created_at ON scans(created_at DESC);
        `;

        const setupResearchQueue = `
            CREATE TABLE IF NOT EXISTS cookie_research_queue (
                id SERIAL PRIMARY KEY,
                cookie_name TEXT NOT NULL,
                domain_pattern TEXT NOT NULL,
                first_seen TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                last_seen TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                occurrences INTEGER DEFAULT 1,
                pattern_category TEXT,
                research_status TEXT DEFAULT 'pending',
                suggested_purpose TEXT,
                suggested_category TEXT,
                auto_confidence FLOAT DEFAULT 0.0,
                research_notes JSONB DEFAULT '{}',
                created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
            );

            CREATE INDEX IF NOT EXISTS idx_cookie_research_status ON cookie_research_queue(research_status);
            CREATE INDEX IF NOT EXISTS idx_cookie_research_name ON cookie_research_queue(cookie_name);
            CREATE INDEX IF NOT EXISTS idx_cookie_research_domain ON cookie_research_queue(domain_pattern);
        `;

        const setupCookieResearch = `
            CREATE TABLE IF NOT EXISTS cookie_research (
                id SERIAL PRIMARY KEY,
                cookie_name VARCHAR(255) NOT NULL,
                findings JSONB NOT NULL,
                researched_at TIMESTAMP DEFAULT NOW()
            );

            CREATE INDEX IF NOT EXISTS idx_cookie_research_snapshot_name ON cookie_research(cookie_name);
            CREATE INDEX IF NOT EXISTS idx_cookie_research_snapshot_at ON cookie_research(researched_at DESC);
        `;
        
        // Add new columns for existing tables
        const addSessionId = `
            ALTER TABLE scans 
            ADD COLUMN IF NOT EXISTS session_id VARCHAR(255);
        `;
        const addScanDuration = `
            ALTER TABLE scans 
            ADD COLUMN IF NOT EXISTS scan_duration INTEGER;
        `;
        const addQueueJobId = `
            ALTER TABLE scans
            ADD COLUMN IF NOT EXISTS queue_job_id VARCHAR(255);
        `;
        const addCrawlDepth = `
            ALTER TABLE scans
            ADD COLUMN IF NOT EXISTS crawl_depth INTEGER DEFAULT 0;
        `;
        const addMaxPages = `
            ALTER TABLE scans
            ADD COLUMN IF NOT EXISTS max_pages INTEGER DEFAULT 1;
        `;
        const addPagesVisited = `
            ALTER TABLE scans
            ADD COLUMN IF NOT EXISTS pages_visited INTEGER DEFAULT 0;
        `;
        const addCrawlFrequency = `
            ALTER TABLE scans
            ADD COLUMN IF NOT EXISTS crawl_frequency VARCHAR(20) DEFAULT 'once';
        `;
        const addNextScanAt = `
            ALTER TABLE scans
            ADD COLUMN IF NOT EXISTS next_scan_at TIMESTAMP WITH TIME ZONE;
        `;

        const setupScheduledScans = `
            CREATE TABLE IF NOT EXISTS scheduled_scans (
                id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
                user_id VARCHAR(255) NOT NULL,
                target_url TEXT NOT NULL,
                crawl_depth INTEGER DEFAULT 0,
                max_pages INTEGER DEFAULT 10,
                crawl_frequency VARCHAR(20) NOT NULL,
                next_run_at TIMESTAMP WITH TIME ZONE NOT NULL,
                last_run_at TIMESTAMP WITH TIME ZONE,
                enabled BOOLEAN DEFAULT true,
                created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_scheduled_scans_next_run ON scheduled_scans(next_run_at) WHERE enabled = true;
        `;

        const setupCookieSignatures = `
            CREATE TABLE IF NOT EXISTS cookie_signatures (
                id SERIAL PRIMARY KEY,
                name VARCHAR(255) NOT NULL UNIQUE,
                company VARCHAR(255),
                category VARCHAR(100),
                description TEXT,
                gdpr_articles JSONB,
                ccpa_relevant BOOLEAN DEFAULT false,
                risk_level VARCHAR(50),
                pattern VARCHAR(500),
                verification_status VARCHAR(50) DEFAULT 'verified',
                verification_source VARCHAR(255),
                first_seen TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                last_verified TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                times_seen INTEGER DEFAULT 1,
                confidence FLOAT DEFAULT 100.0
            );

            CREATE INDEX IF NOT EXISTS idx_cookie_signatures_name ON cookie_signatures(name);
            CREATE INDEX IF NOT EXISTS idx_cookie_signatures_company ON cookie_signatures(company);
            CREATE INDEX IF NOT EXISTS idx_cookie_signatures_risk ON cookie_signatures(risk_level);
            CREATE INDEX IF NOT EXISTS idx_cookie_signatures_status ON cookie_signatures(verification_status);
        `;

        const setupCookiePatterns = `
            CREATE TABLE IF NOT EXISTS cookie_patterns (
                id SERIAL PRIMARY KEY,
                pattern VARCHAR(500) NOT NULL,
                company VARCHAR(255),
                category VARCHAR(100),
                description TEXT,
                examples JSONB,
                confidence FLOAT DEFAULT 70.0,
                created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
            );

            CREATE INDEX IF NOT EXISTS idx_cookie_patterns_pattern ON cookie_patterns(pattern);
        `;

        try {
            await pool.query(setupScans);
            await pool.query(setupResearchQueue);
            await pool.query(setupCookieResearch);
            await pool.query(addSessionId);
            await pool.query(addScanDuration);
            await pool.query(addQueueJobId);
            await pool.query(addCrawlDepth);
            await pool.query(addMaxPages);
            await pool.query(addPagesVisited);
            await pool.query(addCrawlFrequency);
            await pool.query(addNextScanAt);
            await pool.query(setupScheduledScans);
            await pool.query(setupCookieSignatures);
            await pool.query(setupCookiePatterns);
            console.log('Database schema ensured (scans + scheduled_scans + cookie tables).');
        } catch (e) {
            console.error('Database migration failed:', e);
            throw e;
        }
    }

async create(targetUrl: string, _userIdOrNull: any, sessionId?: string, crawlConfig?: { crawlDepth?: number; maxPages?: number; crawlFrequency?: string }): Promise<ScanRecord> {
        if (this.useInMemory) {
            const id = crypto.randomUUID();
            const scan: InMemoryScan = {
                id,
                target_url: targetUrl,
                status: 'queued',
                risk_score: null,
                findings: null,
                session_id: sessionId || null,
                queue_job_id: null,
                scan_duration: null,
                crawl_depth: crawlConfig?.crawlDepth ?? 0,
                max_pages: crawlConfig?.maxPages ?? 1,
                pages_visited: 0,
                crawl_frequency: crawlConfig?.crawlFrequency ?? 'once',
                next_scan_at: null,
                created_at: new Date()
            };
            this.inMemoryScans.set(id, scan);
            return scan as ScanRecord;
        }
        
        const text = `
            INSERT INTO scans (target_url, status, session_id, crawl_depth, max_pages, crawl_frequency)
            VALUES ($1, 'queued', $2, $3, $4, $5)
            RETURNING *
        `;
        
        const maxRetries = 3;
        let lastError;
        
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                const res = await pool.query(text, [
                    targetUrl,
                    sessionId,
                    crawlConfig?.crawlDepth ?? 0,
                    crawlConfig?.maxPages ?? 1,
                    crawlConfig?.crawlFrequency ?? 'once',
                ]);
                return res.rows[0];
            } catch (error) {
                lastError = error;
                logger.warn({ err: error, attempt }, 'Database create attempt failed');
                if (attempt < maxRetries) {
                    await new Promise(resolve => setTimeout(resolve, 200 * attempt));
                }
            }
        }
        
        throw new Error(`Failed to create scan record after ${maxRetries} attempts: ${lastError instanceof Error ? lastError.message : String(lastError)}`);
    }

async updateStatus(id: string, status: string, result?: ScanResult, report?: ComplianceReport, scanDuration?: number): Promise<ScanRecord> {
        if (this.useInMemory) {
            const scan = this.inMemoryScans.get(id);
            if (!scan) {
                throw new Error(`Scan ${id} not found`);
            }
            scan.status = status;
            if (result && report) {
                scan.risk_score = report.riskScore;
                scan.findings = { scan: result, report };
            }
            if (scanDuration) {
                scan.scan_duration = scanDuration;
            }
            return scan as ScanRecord;
        }
        
        let text = `UPDATE scans SET status = $2 WHERE id = $1 RETURNING *`;
        let params: any[] = [id, status];

        if (result && report) {
            text = `
            UPDATE scans 
            SET status = $2, 
                risk_score = $3, 
                findings = $4,
                scan_duration = $5
            WHERE id = $1 
            RETURNING *
        `;
            params = [id, status, report.riskScore, { scan: result, report }, scanDuration];
        } else if (scanDuration) {
            text = `UPDATE scans SET status = $2, scan_duration = $3 WHERE id = $1 RETURNING *`;
            params = [id, status, scanDuration];
        }

        const maxRetries = 3;
        let lastError;
        
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                const res = await pool.query(text, params);
                if (!res.rows[0]) {
                    throw new Error(
                        `Scan ${id} not found while setting status "${status}". ` +
                        'Ensure API and worker use the same DATABASE_URL.'
                    );
                }
                return res.rows[0];
            } catch (error) {
                lastError = error;
                logger.warn({ err: error, attempt }, 'Database update attempt failed');
                if (attempt < maxRetries) {
                    await new Promise(resolve => setTimeout(resolve, 200 * attempt));
                }
            }
        }
        
        throw new Error(`Failed to update scan status after ${maxRetries} attempts: ${lastError instanceof Error ? lastError.message : String(lastError)}`);
    }

    async setQueueJobId(id: string, queueJobId: string | null): Promise<void> {
        if (this.useInMemory) {
            const scan = this.inMemoryScans.get(id);
            if (scan) scan.queue_job_id = queueJobId;
            return;
        }
        const text = `UPDATE scans SET queue_job_id = $2 WHERE id = $1`;
        await pool.query(text, [id, queueJobId]);
    }

    async clearQueueJobId(id: string): Promise<void> {
        if (this.useInMemory) {
            const scan = this.inMemoryScans.get(id);
            if (scan) scan.queue_job_id = null;
            return;
        }
        const text = `UPDATE scans SET queue_job_id = NULL WHERE id = $1`;
        await pool.query(text, [id]);
    }

    async updatePagesVisited(id: string, pagesVisited: number): Promise<void> {
        if (this.useInMemory) {
            const scan = this.inMemoryScans.get(id);
            if (scan) scan.pages_visited = pagesVisited;
            return;
        }
        await pool.query('UPDATE scans SET pages_visited = $2 WHERE id = $1', [id, pagesVisited]);
    }

    async findByQueueJobId(queueJobId: string): Promise<ScanRecord | null> {
        if (this.useInMemory) {
            for (const scan of this.inMemoryScans.values()) {
                if (scan.queue_job_id === queueJobId) return scan as ScanRecord;
            }
            return null;
        }
        const text = `SELECT * FROM scans WHERE queue_job_id = $1 ORDER BY created_at DESC LIMIT 1`;
        const res = await pool.query(text, [queueJobId]);
        return res.rows[0] || null;
    }

    async findById(id: string): Promise<ScanRecord | null> {
        if (this.useInMemory) {
            return this.inMemoryScans.get(id) as ScanRecord || null;
        }
        const text = 'SELECT * FROM scans WHERE id = $1';
        const res = await pool.query(text, [id]);
        return res.rows[0] || null;
    }

    async findAll(limit: number = 50): Promise<ScanRecord[]> {
        if (this.useInMemory) {
            return Array.from(this.inMemoryScans.values())
                .sort((a, b) => b.created_at.getTime() - a.created_at.getTime())
                .slice(0, limit) as ScanRecord[];
        }
        const text = 'SELECT * FROM scans ORDER BY created_at DESC LIMIT $1';
        const res = await pool.query(text, [limit]);
        return res.rows;
    }

    async seedCookieSignatures(): Promise<void> {
        console.log('Cookie signatures loaded from code (in-memory mode)');
    }
}
