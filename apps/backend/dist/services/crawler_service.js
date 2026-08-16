"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CrawlerService = void 0;
const tracker_db_1 = require("../data/tracker_db");
const scan_queue_1 = require("../queue/scan.queue");
const research_engine_1 = require("../intelligence/research_engine");
const ai_client_1 = require("./ai_client");
const logger_1 = require("../utils/logger");
const browser_pool_1 = require("./browser.pool");
const crawl_config_1 = require("../config/crawl.config");
function normalizeUrl(url, baseOrigin) {
    try {
        const parsed = new URL(url, baseOrigin);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
            return null;
        if (parsed.origin !== baseOrigin)
            return null;
        parsed.hash = '';
        return parsed.origin + parsed.pathname + parsed.search;
    }
    catch {
        return null;
    }
}
class CrawlerService {
    async init() {
        // Pool manages browser lifecycle
    }
    async close() {
        await browser_pool_1.BrowserPool.getInstance().cleanup();
    }
    async enqueue(targetUrl, scanId, userId = null, crawlConfig) {
        const used = process.memoryUsage();
        const heapLimit = 800 * 1024 * 1024;
        if (used.heapUsed > heapLimit) {
            logger_1.logger.warn('Server memory load high - triggering garbage collection');
            if (global.gc)
                global.gc();
        }
        const job = await scan_queue_1.scanQueue.add({
            url: targetUrl,
            scanId,
            userId,
            crawlConfig,
        });
        return job.id;
    }
    async getJobStatus(jobId) {
        const job = await scan_queue_1.scanQueue.getJob(jobId);
        if (!job)
            return undefined;
        const state = await job.getState();
        let status = 'queued';
        if (state === 'active')
            status = 'processing';
        else if (state === 'completed')
            status = 'completed';
        else if (state === 'failed')
            status = 'failed';
        else if (state === 'waiting')
            status = 'queued';
        return {
            id: jobId,
            url: job.data.url,
            status,
            result: job.returnvalue,
            error: job.failedReason,
            progress: job.progress()
        };
    }
    async scanUrl(targetUrl, crawlConfig) {
        const config = crawlConfig || crawl_config_1.DEPTH_PRESETS.quick;
        const startTime = Date.now();
        const browserPool = browser_pool_1.BrowserPool.getInstance();
        const context = await browserPool.createContext();
        const allScripts = [];
        const allCookies = new Map();
        const visitedUrls = new Set();
        const pagesScanned = [];
        const parsedOrigin = new URL(targetUrl).origin;
        try {
            if (config.maxPages <= 1) {
                // Single-page mode (original behavior, faster)
                await this.scanSinglePage(context, targetUrl, allScripts, allCookies, config.pageTimeout);
                pagesScanned.push(targetUrl);
            }
            else {
                // Multi-page BFS mode
                const queue = [{ url: targetUrl, depth: 0 }];
                visitedUrls.add(normalizeUrl(targetUrl, parsedOrigin) || targetUrl);
                while (queue.length > 0 && pagesScanned.length < config.maxPages) {
                    const { url: currentUrl, depth } = queue.shift();
                    const normalizedCurrent = normalizeUrl(currentUrl, parsedOrigin);
                    if (!normalizedCurrent)
                        continue;
                    const elapsed = Date.now() - startTime;
                    if (elapsed > config.totalTimeout) {
                        logger_1.logger.warn({ targetUrl, elapsed, pagesScanned: pagesScanned.length }, 'Multi-page crawl hit total timeout');
                        break;
                    }
                    try {
                        const links = await this.scanSinglePage(context, currentUrl, allScripts, allCookies, config.pageTimeout);
                        pagesScanned.push(currentUrl);
                        if (depth < config.maxDepth) {
                            for (const link of links) {
                                const normalized = normalizeUrl(link, parsedOrigin);
                                if (normalized && !visitedUrls.has(normalized) && pagesScanned.length < config.maxPages) {
                                    visitedUrls.add(normalized);
                                    queue.push({ url: link, depth: depth + 1 });
                                }
                            }
                        }
                    }
                    catch (pageError) {
                        logger_1.logger.warn({ err: pageError, url: currentUrl }, 'Failed to scan page in multi-page mode, skipping');
                    }
                }
            }
        }
        finally {
            await browserPool.releaseContext(context);
        }
        const cookies = Array.from(allCookies.values());
        const result = {
            url: targetUrl,
            cookies,
            scripts: allScripts,
            riskScore: 0,
            pagesVisited: pagesScanned.length,
            pagesScanned,
            crawlDuration: Math.round((Date.now() - startTime) / 1000),
        };
        this.researchUnknownCookies(result.cookies, targetUrl).catch(error => {
            logger_1.logger.error({ err: error }, 'Error in auto-research');
        });
        return result;
    }
    async scanSinglePage(context, url, allScripts, allCookies, pageTimeout) {
        const page = await context.newPage();
        const links = [];
        const parsedOrigin = new URL(url).origin;
        page.on('request', (request) => {
            const reqUrl = request.url();
            const resourceType = request.resourceType();
            if (resourceType === 'script') {
                const tracker = (0, tracker_db_1.detectTracker)(reqUrl);
                allScripts.push({
                    url: reqUrl,
                    tracker: tracker ? { name: tracker.name, category: tracker.category } : undefined,
                    pageUrl: url,
                });
            }
        });
        try {
            await page.goto(url, {
                waitUntil: 'domcontentloaded',
                timeout: pageTimeout,
            });
            await page.waitForTimeout(3000);
            const contextCookies = await context.cookies();
            for (const c of contextCookies) {
                const key = `${c.name}::${c.domain}::${c.path}`;
                if (!allCookies.has(key)) {
                    const tracker = (0, tracker_db_1.detectTracker)('', c.name);
                    allCookies.set(key, {
                        name: c.name,
                        domain: c.domain,
                        path: c.path,
                        expires: c.expires,
                        secure: c.secure,
                        httpOnly: c.httpOnly,
                        tracker: tracker ? { name: tracker.name, category: tracker.category } : undefined,
                    });
                }
            }
            const discoveredLinks = await page.evaluate((origin) => {
                const anchors = document.querySelectorAll('a[href]');
                const hrefs = [];
                anchors.forEach((a) => {
                    const href = a.href;
                    if (href && !href.startsWith('#') && !href.startsWith('javascript:') && !href.startsWith('mailto:')) {
                        try {
                            const parsed = new URL(href, origin);
                            if (parsed.origin === origin) {
                                hrefs.push(parsed.origin + parsed.pathname + parsed.search);
                            }
                        }
                        catch { }
                    }
                });
                return [...new Set(hrefs)];
            }, parsedOrigin);
            links.push(...discoveredLinks);
        }
        catch (error) {
            if (allScripts.length === 0 && allCookies.size === 0) {
                throw error;
            }
        }
        finally {
            await page.close();
        }
        return links;
    }
    async researchUnknownCookies(cookies, targetUrl) {
        try {
            const researchEngine = research_engine_1.ResearchEngine.getInstance();
            const unknownCookies = cookies
                .filter(cookie => !cookie.tracker)
                .map(cookie => ({
                name: cookie.name,
                domain: cookie.domain
            }));
            if (unknownCookies.length > 0) {
                console.log(`Found ${unknownCookies.length} unknown cookies for research:`, unknownCookies.map(c => c.name).join(', '));
                await researchEngine.processUnknownCookies(unknownCookies, targetUrl);
                try {
                    const aiClient = new ai_client_1.AIClient();
                    await aiClient.analyzeCookies(targetUrl, unknownCookies);
                }
                catch (aiErr) {
                    console.error('AI research failed:', aiErr);
                }
            }
        }
        catch (error) {
            console.error('Error in cookie research:', error);
        }
    }
}
exports.CrawlerService = CrawlerService;
