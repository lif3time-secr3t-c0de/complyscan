import { scanQueue } from '../queue/scan.queue';
import { redisConfig } from '../queue/redis.config';
import { CrawlerService } from '../services/crawler_service';
import { AnalyzerService } from '../services/analyzer_service';
import { PdfService } from '../services/pdf_service';
import { ScanRepository } from '../data/scan_repo';
import { AutoTrainingService } from '../services/autoTraining';
import { logger } from '../utils/logger';
import fs from 'fs';
import path from 'path';

const crawler = new CrawlerService();
const analyzer = new AnalyzerService();
const scanRepo = new ScanRepository();
const pdfService = new PdfService();
const autoTrainingService = new AutoTrainingService();

const concurrency = Number(process.env.MAX_CONCURRENT_SCANS || 3);
const scanJobTimeoutMs = Number(process.env.SCAN_JOB_TIMEOUT_MS || 300000);
const scanStepTimeoutMs = Number(process.env.SCAN_STEP_TIMEOUT_MS || scanJobTimeoutMs);
const workerTraceFile = process.env.WORKER_TRACE_FILE
    ? path.resolve(process.cwd(), process.env.WORKER_TRACE_FILE)
    : '';

function safeRedisUrl(input: string): string {
    try {
        const parsed = new URL(input);
        parsed.password = parsed.password ? '***' : '';
        return parsed.toString();
    } catch {
        return input;
    }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => {
            reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s`));
        }, timeoutMs);

        promise
            .then((value) => {
                clearTimeout(timer);
                resolve(value);
            })
            .catch((error) => {
                clearTimeout(timer);
                reject(error);
            });
    });
}

function trace(scanId: string, stage: string): void {
    if (!workerTraceFile) return;
    const line = `${new Date().toISOString()} scan=${scanId} stage=${stage}\n`;
    try {
        fs.appendFileSync(workerTraceFile, line);
    } catch {
        // ignore trace failures
    }
}

if (workerTraceFile) {
    try {
        fs.appendFileSync(workerTraceFile, `${new Date().toISOString()} worker=startup pid=${process.pid}\n`);
    } catch {
        // ignore
    }
}

logger.info(
    { concurrency, queue: scanQueue.name, redisUrl: safeRedisUrl(redisConfig.url), scanJobTimeoutMs, scanStepTimeoutMs },
    'Scan worker started'
);

function setProgress(job: any, value: number, scanId: string): void {
    job.progress(value).catch((err: any) => {
        logger.warn({ err, scanId, progress: value }, 'Failed to update job progress');
    });
}

async function recoverStaleActiveJobsOnStartup(): Promise<void> {
    const staleActive = await scanQueue.getJobs(['active'], 0, 500, true);
    if (!staleActive.length) {
        return;
    }

    logger.warn({ count: staleActive.length }, 'Recovering stale active jobs on worker startup');

    for (const job of staleActive) {
        const scanId = String(job.data?.scanId || '');
        try {
            await job.moveToFailed(new Error('Recovered stale active job on worker startup'), true);
        } catch (moveError) {
            logger.warn({ err: moveError, jobId: job.id, scanId }, 'Failed to move stale job to failed');
        }

        if (scanId) {
            try {
                await scanRepo.updateStatus(scanId, 'failed');
            } catch (statusError) {
                logger.warn({ err: statusError, scanId, jobId: job.id }, 'Failed to set stale scan status to failed');
            }
        }
    }

    try {
        const cleaned = await scanQueue.clean(0, 'active');
        logger.warn({ cleaned: cleaned.length }, 'Cleaned active jobs after stale recovery');
    } catch (cleanError) {
        logger.warn({ err: cleanError }, 'Failed to clean active jobs after recovery');
    }
}

const processHandler = async (job: any) => {
    const { url, scanId, crawlConfig } = job.data;
    const startTime = Date.now();
    trace(scanId, 'job-start');
    logger.info({ jobId: job.id, scanId, url, crawlConfig }, 'Processing scan job');

    try {
        setProgress(job, 10, scanId);
        trace(scanId, 'progress-10');

        await withTimeout(scanRepo.updateStatus(scanId, 'processing'), 15000, `scan ${scanId} set processing status`);
        trace(scanId, 'db-processing');

        await withTimeout(Promise.resolve(crawler.init()), 15000, `scan ${scanId} crawler init`);
        setProgress(job, 20, scanId);
        trace(scanId, 'crawler-init');

        const scanResult = await withTimeout(
            crawler.scanUrl(url, crawlConfig),
            crawlConfig?.totalTimeout || scanStepTimeoutMs,
            `scan ${scanId} crawl phase`
        ) as any;
        setProgress(job, 60, scanId);
        trace(scanId, 'crawl-done');

        // Update pages visited
        if (scanResult.pagesVisited) {
            await scanRepo.updatePagesVisited(scanId, scanResult.pagesVisited).catch(() => {});
        }

        const report = await withTimeout(
            analyzer.analyze(scanResult),
            scanStepTimeoutMs,
            `scan ${scanId} analysis phase`
        );
        setProgress(job, 80, scanId);
        trace(scanId, 'analyze-done');

        const scanDuration = Math.round((Date.now() - startTime) / 1000);

        await withTimeout(
            scanRepo.updateStatus(scanId, 'completed', scanResult, report, scanDuration),
            15000,
            `scan ${scanId} set completed status`
        );
        trace(scanId, 'db-completed');

        try {
            await withTimeout(
                pdfService.generateReport(scanId, {
                url: scanResult.url,
                scanDate: new Date().toLocaleDateString(),
                riskLevel: report.riskLevel,
                summary: report.summary,
                violationsCount: report.violations.length,
                violations: report.violations,
                topCookies: [],
                financialBlock: report.financialBlock,
                pagesScanned: scanResult.pagesScanned,
                }),
                45000,
                `scan ${scanId} pdf generation`
            );
        } catch (pdfError: any) {
            logger.warn({ err: pdfError, scanId }, 'PDF generation failed (non-fatal)');
        }

        setProgress(job, 100, scanId);
        logger.info({ scanId, scanDuration }, 'Scan job completed');
        trace(scanId, 'job-completed');

        autoTrainingService.learnFromScan(scanId).catch((err: any) => {
            logger.warn({ err, scanId }, 'Auto-training failed (non-fatal)');
        });

        return { success: true, report, scanDuration };
    } catch (error: any) {
        logger.error({ err: error, scanId }, 'Scan job failed');
        trace(scanId, `job-error:${String(error?.message || error)}`);
        try {
            await scanRepo.updateStatus(scanId, 'failed');
            trace(scanId, 'db-failed');
        } catch (statusError: any) {
            logger.error({ err: statusError, scanId }, 'Failed to update status to failed');
            trace(scanId, `db-failed-error:${String(statusError?.message || statusError)}`);
        }
        throw error;
    }
};

recoverStaleActiveJobsOnStartup()
    .then(() => scanQueue.process(concurrency, processHandler))
    .then(() => {
    logger.info({ queue: scanQueue.name, concurrency }, 'Scan worker processor attached');
    trace('system', `processor-attached pid=${process.pid}`);
})
    .catch((err: any) => {
    logger.error({ err, queue: scanQueue.name }, 'Failed to attach scan worker processor');
    trace('system', `processor-attach-failed:${String(err?.message || err)}`);
});

scanQueue.on('error', (err: any) => {
    logger.error({ err }, 'Scan queue error');
    trace('system', `event-error err=${String(err?.message || err)}`);
});

scanQueue.on('lock-extension-failed', (job: any, err: any) => {
    logger.error({ err, jobId: job?.id, scanId: job?.data?.scanId }, 'Scan job lock extension failed');
    trace(job?.data?.scanId || 'system', `event-lock-extension-failed jobId=${job?.id} err=${String(err?.message || err)}`);
});

scanQueue.on('waiting', (jobId: string) => {
    logger.info({ jobId }, 'Scan job waiting');
    trace('system', `event-waiting jobId=${jobId}`);
});

scanQueue.on('active', (job: any) => {
    logger.info({ jobId: job?.id, scanId: job?.data?.scanId }, 'Scan job active');
    trace(job?.data?.scanId || 'system', `event-active jobId=${job?.id}`);
});

scanQueue.on('completed', (job: any) => {
    logger.info({ jobId: job?.id, scanId: job?.data?.scanId }, 'Scan job completed event');
    trace(job?.data?.scanId || 'system', `event-completed jobId=${job?.id}`);
});

scanQueue.on('failed', (job: any, err: Error) => {
    logger.error({ err, jobId: job?.id, scanId: job?.data?.scanId }, 'Scan job failed event');
    trace(job?.data?.scanId || 'system', `event-failed jobId=${job?.id} err=${String(err?.message || err)}`);
});

scanQueue.on('stalled', (job: any) => {
    logger.warn({ jobId: job?.id, scanId: job?.data?.scanId }, 'Scan job stalled');
    trace(job?.data?.scanId || 'system', `event-stalled jobId=${job?.id}`);
});

process.on('SIGTERM', async () => {
    logger.info('Worker shutting down');
    await crawler.close();
    await scanQueue.close();
    process.exit(0);
});
