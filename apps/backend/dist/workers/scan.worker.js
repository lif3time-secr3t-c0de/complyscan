"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const scan_queue_1 = require("../queue/scan.queue");
const redis_config_1 = require("../queue/redis.config");
const crawler_service_1 = require("../services/crawler_service");
const analyzer_service_1 = require("../services/analyzer_service");
const pdf_service_1 = require("../services/pdf_service");
const scan_repo_1 = require("../data/scan_repo");
const autoTraining_1 = require("../services/autoTraining");
const logger_1 = require("../utils/logger");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const crawler = new crawler_service_1.CrawlerService();
const analyzer = new analyzer_service_1.AnalyzerService();
const scanRepo = new scan_repo_1.ScanRepository();
const pdfService = new pdf_service_1.PdfService();
const autoTrainingService = new autoTraining_1.AutoTrainingService();
const concurrency = Number(process.env.MAX_CONCURRENT_SCANS || 3);
const scanJobTimeoutMs = Number(process.env.SCAN_JOB_TIMEOUT_MS || 300000);
const scanStepTimeoutMs = Number(process.env.SCAN_STEP_TIMEOUT_MS || scanJobTimeoutMs);
const workerTraceFile = process.env.WORKER_TRACE_FILE
    ? path_1.default.resolve(process.cwd(), process.env.WORKER_TRACE_FILE)
    : '';
function safeRedisUrl(input) {
    try {
        const parsed = new URL(input);
        parsed.password = parsed.password ? '***' : '';
        return parsed.toString();
    }
    catch {
        return input;
    }
}
function withTimeout(promise, timeoutMs, label) {
    return new Promise((resolve, reject) => {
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
function trace(scanId, stage) {
    if (!workerTraceFile)
        return;
    const line = `${new Date().toISOString()} scan=${scanId} stage=${stage}\n`;
    try {
        fs_1.default.appendFileSync(workerTraceFile, line);
    }
    catch {
        // ignore trace failures
    }
}
if (workerTraceFile) {
    try {
        fs_1.default.appendFileSync(workerTraceFile, `${new Date().toISOString()} worker=startup pid=${process.pid}\n`);
    }
    catch {
        // ignore
    }
}
logger_1.logger.info({ concurrency, queue: scan_queue_1.scanQueue.name, redisUrl: safeRedisUrl(redis_config_1.redisConfig.url), scanJobTimeoutMs, scanStepTimeoutMs }, 'Scan worker started');
function setProgress(job, value, scanId) {
    job.progress(value).catch((err) => {
        logger_1.logger.warn({ err, scanId, progress: value }, 'Failed to update job progress');
    });
}
async function recoverStaleActiveJobsOnStartup() {
    const staleActive = await scan_queue_1.scanQueue.getJobs(['active'], 0, 500, true);
    if (!staleActive.length) {
        return;
    }
    logger_1.logger.warn({ count: staleActive.length }, 'Recovering stale active jobs on worker startup');
    for (const job of staleActive) {
        const scanId = String(job.data?.scanId || '');
        try {
            await job.moveToFailed(new Error('Recovered stale active job on worker startup'), true);
        }
        catch (moveError) {
            logger_1.logger.warn({ err: moveError, jobId: job.id, scanId }, 'Failed to move stale job to failed');
        }
        if (scanId) {
            try {
                await scanRepo.updateStatus(scanId, 'failed');
            }
            catch (statusError) {
                logger_1.logger.warn({ err: statusError, scanId, jobId: job.id }, 'Failed to set stale scan status to failed');
            }
        }
    }
    try {
        const cleaned = await scan_queue_1.scanQueue.clean(0, 'active');
        logger_1.logger.warn({ cleaned: cleaned.length }, 'Cleaned active jobs after stale recovery');
    }
    catch (cleanError) {
        logger_1.logger.warn({ err: cleanError }, 'Failed to clean active jobs after recovery');
    }
}
const processHandler = async (job) => {
    const { url, scanId, crawlConfig } = job.data;
    const startTime = Date.now();
    trace(scanId, 'job-start');
    logger_1.logger.info({ jobId: job.id, scanId, url, crawlConfig }, 'Processing scan job');
    try {
        setProgress(job, 10, scanId);
        trace(scanId, 'progress-10');
        await withTimeout(scanRepo.updateStatus(scanId, 'processing'), 15000, `scan ${scanId} set processing status`);
        trace(scanId, 'db-processing');
        await withTimeout(Promise.resolve(crawler.init()), 15000, `scan ${scanId} crawler init`);
        setProgress(job, 20, scanId);
        trace(scanId, 'crawler-init');
        const scanResult = await withTimeout(crawler.scanUrl(url, crawlConfig), crawlConfig?.totalTimeout || scanStepTimeoutMs, `scan ${scanId} crawl phase`);
        setProgress(job, 60, scanId);
        trace(scanId, 'crawl-done');
        // Update pages visited
        if (scanResult.pagesVisited) {
            await scanRepo.updatePagesVisited(scanId, scanResult.pagesVisited).catch(() => { });
        }
        const report = await withTimeout(analyzer.analyze(scanResult), scanStepTimeoutMs, `scan ${scanId} analysis phase`);
        setProgress(job, 80, scanId);
        trace(scanId, 'analyze-done');
        const scanDuration = Math.round((Date.now() - startTime) / 1000);
        await withTimeout(scanRepo.updateStatus(scanId, 'completed', scanResult, report, scanDuration), 15000, `scan ${scanId} set completed status`);
        trace(scanId, 'db-completed');
        try {
            await withTimeout(pdfService.generateReport(scanId, {
                url: scanResult.url,
                scanDate: new Date().toLocaleDateString(),
                riskLevel: report.riskLevel,
                summary: report.summary,
                violationsCount: report.violations.length,
                violations: report.violations,
                topCookies: [],
                financialBlock: report.financialBlock,
                pagesScanned: scanResult.pagesScanned,
            }), 45000, `scan ${scanId} pdf generation`);
        }
        catch (pdfError) {
            logger_1.logger.warn({ err: pdfError, scanId }, 'PDF generation failed (non-fatal)');
        }
        setProgress(job, 100, scanId);
        logger_1.logger.info({ scanId, scanDuration }, 'Scan job completed');
        trace(scanId, 'job-completed');
        autoTrainingService.learnFromScan(scanId).catch((err) => {
            logger_1.logger.warn({ err, scanId }, 'Auto-training failed (non-fatal)');
        });
        return { success: true, report, scanDuration };
    }
    catch (error) {
        logger_1.logger.error({ err: error, scanId }, 'Scan job failed');
        trace(scanId, `job-error:${String(error?.message || error)}`);
        try {
            await scanRepo.updateStatus(scanId, 'failed');
            trace(scanId, 'db-failed');
        }
        catch (statusError) {
            logger_1.logger.error({ err: statusError, scanId }, 'Failed to update status to failed');
            trace(scanId, `db-failed-error:${String(statusError?.message || statusError)}`);
        }
        throw error;
    }
};
recoverStaleActiveJobsOnStartup()
    .then(() => scan_queue_1.scanQueue.process(concurrency, processHandler))
    .then(() => {
    logger_1.logger.info({ queue: scan_queue_1.scanQueue.name, concurrency }, 'Scan worker processor attached');
    trace('system', `processor-attached pid=${process.pid}`);
})
    .catch((err) => {
    logger_1.logger.error({ err, queue: scan_queue_1.scanQueue.name }, 'Failed to attach scan worker processor');
    trace('system', `processor-attach-failed:${String(err?.message || err)}`);
});
scan_queue_1.scanQueue.on('error', (err) => {
    logger_1.logger.error({ err }, 'Scan queue error');
    trace('system', `event-error err=${String(err?.message || err)}`);
});
scan_queue_1.scanQueue.on('lock-extension-failed', (job, err) => {
    logger_1.logger.error({ err, jobId: job?.id, scanId: job?.data?.scanId }, 'Scan job lock extension failed');
    trace(job?.data?.scanId || 'system', `event-lock-extension-failed jobId=${job?.id} err=${String(err?.message || err)}`);
});
scan_queue_1.scanQueue.on('waiting', (jobId) => {
    logger_1.logger.info({ jobId }, 'Scan job waiting');
    trace('system', `event-waiting jobId=${jobId}`);
});
scan_queue_1.scanQueue.on('active', (job) => {
    logger_1.logger.info({ jobId: job?.id, scanId: job?.data?.scanId }, 'Scan job active');
    trace(job?.data?.scanId || 'system', `event-active jobId=${job?.id}`);
});
scan_queue_1.scanQueue.on('completed', (job) => {
    logger_1.logger.info({ jobId: job?.id, scanId: job?.data?.scanId }, 'Scan job completed event');
    trace(job?.data?.scanId || 'system', `event-completed jobId=${job?.id}`);
});
scan_queue_1.scanQueue.on('failed', (job, err) => {
    logger_1.logger.error({ err, jobId: job?.id, scanId: job?.data?.scanId }, 'Scan job failed event');
    trace(job?.data?.scanId || 'system', `event-failed jobId=${job?.id} err=${String(err?.message || err)}`);
});
scan_queue_1.scanQueue.on('stalled', (job) => {
    logger_1.logger.warn({ jobId: job?.id, scanId: job?.data?.scanId }, 'Scan job stalled');
    trace(job?.data?.scanId || 'system', `event-stalled jobId=${job?.id}`);
});
process.on('SIGTERM', async () => {
    logger_1.logger.info('Worker shutting down');
    await crawler.close();
    await scan_queue_1.scanQueue.close();
    process.exit(0);
});
