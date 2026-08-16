import { Browser, Page, Cookie, BrowserContext } from 'playwright';
import { KNOWN_TRACKERS, detectTracker } from '../data/tracker_db';
import { scanQueue, ScanJobData } from '../queue/scan.queue';
import { ResearchEngine } from '../intelligence/research_engine';
import { AIClient } from './ai_client';
import { logger } from '../utils/logger';
import { BrowserPool } from './browser.pool';
import { CrawlConfig, DEPTH_PRESETS } from '../config/crawl.config';

export interface ScanResult {
    url: string;
    cookies: DetectedCookie[];
    scripts: DetectedScript[];
    riskScore: number;
    pagesVisited: number;
    pagesScanned: string[];
    crawlDuration: number;
}

export interface DetectedCookie {
    name: string;
    domain: string;
    path: string;
    expires: number;
    secure: boolean;
    httpOnly: boolean;
    tracker?: { name: string; category: string };
}

export interface DetectedScript {
    url: string;
    tracker?: { name: string; category: string };
    pageUrl?: string;
}

export interface JobStatus {
    id: string;
    url: string;
    status: 'queued' | 'processing' | 'completed' | 'failed';
    result?: ScanResult;
    error?: string;
    progress: number;
}

interface QueuedPage {
    url: string;
    depth: number;
}

function normalizeUrl(url: string, baseOrigin: string): string | null {
    try {
        const parsed = new URL(url, baseOrigin);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
        if (parsed.origin !== baseOrigin) return null;
        parsed.hash = '';
        return parsed.origin + parsed.pathname + parsed.search;
    } catch {
        return null;
    }
}

export class CrawlerService {
    async init() {
        // Pool manages browser lifecycle
    }

    async close() {
        await BrowserPool.getInstance().cleanup();
    }

    async enqueue(targetUrl: string, scanId: string, userId: string | null = null, crawlConfig?: CrawlConfig): Promise<string> {
        const used = process.memoryUsage();
        const heapLimit = 800 * 1024 * 1024;
        if (used.heapUsed > heapLimit) {
            logger.warn('Server memory load high - triggering garbage collection');
            if (global.gc) global.gc();
        }

        const job = await scanQueue.add({
            url: targetUrl,
            scanId,
            userId,
            crawlConfig,
        });

        return job.id as string;
    }

    async getJobStatus(jobId: string): Promise<JobStatus | undefined> {
        const job = await scanQueue.getJob(jobId);
        if (!job) return undefined;

        const state = await job.getState();
        let status: 'queued' | 'processing' | 'completed' | 'failed' = 'queued';

        if (state === 'active') status = 'processing';
        else if (state === 'completed') status = 'completed';
        else if (state === 'failed') status = 'failed';
        else if (state === 'waiting') status = 'queued';

        return {
            id: jobId,
            url: job.data.url,
            status,
            result: job.returnvalue,
            error: job.failedReason,
            progress: job.progress()
        };
    }

    async scanUrl(targetUrl: string, crawlConfig?: CrawlConfig): Promise<ScanResult> {
        const config = crawlConfig || DEPTH_PRESETS.quick;
        const startTime = Date.now();
        const browserPool = BrowserPool.getInstance();
        const context = await browserPool.createContext();

        const allScripts: DetectedScript[] = [];
        const allCookies: Map<string, DetectedCookie> = new Map();
        const visitedUrls: Set<string> = new Set();
        const pagesScanned: string[] = [];

        const parsedOrigin = new URL(targetUrl).origin;

        try {
            if (config.maxPages <= 1) {
                // Single-page mode (original behavior, faster)
                await this.scanSinglePage(context, targetUrl, allScripts, allCookies, config.pageTimeout);
                pagesScanned.push(targetUrl);
            } else {
                // Multi-page BFS mode
                const queue: QueuedPage[] = [{ url: targetUrl, depth: 0 }];
                visitedUrls.add(normalizeUrl(targetUrl, parsedOrigin) || targetUrl);

                while (queue.length > 0 && pagesScanned.length < config.maxPages) {
                    const { url: currentUrl, depth } = queue.shift()!;
                    const normalizedCurrent = normalizeUrl(currentUrl, parsedOrigin);
                    if (!normalizedCurrent) continue;

                    const elapsed = Date.now() - startTime;
                    if (elapsed > config.totalTimeout) {
                        logger.warn({ targetUrl, elapsed, pagesScanned: pagesScanned.length }, 'Multi-page crawl hit total timeout');
                        break;
                    }

                    try {
                        const links = await this.scanSinglePage(
                            context,
                            currentUrl,
                            allScripts,
                            allCookies,
                            config.pageTimeout
                        );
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
                    } catch (pageError) {
                        logger.warn({ err: pageError, url: currentUrl }, 'Failed to scan page in multi-page mode, skipping');
                    }
                }
            }
        } finally {
            await browserPool.releaseContext(context);
        }

        const cookies = Array.from(allCookies.values());
        const result: ScanResult = {
            url: targetUrl,
            cookies,
            scripts: allScripts,
            riskScore: 0,
            pagesVisited: pagesScanned.length,
            pagesScanned,
            crawlDuration: Math.round((Date.now() - startTime) / 1000),
        };

        this.researchUnknownCookies(result.cookies, targetUrl).catch(error => {
            logger.error({ err: error }, 'Error in auto-research');
        });

        return result;
    }

    private async scanSinglePage(
        context: BrowserContext,
        url: string,
        allScripts: DetectedScript[],
        allCookies: Map<string, DetectedCookie>,
        pageTimeout: number
    ): Promise<string[]> {
        const page = await context.newPage();
        const links: string[] = [];
        const parsedOrigin = new URL(url).origin;

        page.on('request', (request) => {
            const reqUrl = request.url();
            const resourceType = request.resourceType();

            if (resourceType === 'script') {
                const tracker = detectTracker(reqUrl);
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
                    const tracker = detectTracker('', c.name);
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

            const discoveredLinks = await page.evaluate((origin: string) => {
                const anchors = document.querySelectorAll('a[href]');
                const hrefs: string[] = [];
                anchors.forEach((a) => {
                    const href = (a as HTMLAnchorElement).href;
                    if (href && !href.startsWith('#') && !href.startsWith('javascript:') && !href.startsWith('mailto:')) {
                        try {
                            const parsed = new URL(href, origin);
                            if (parsed.origin === origin) {
                                hrefs.push(parsed.origin + parsed.pathname + parsed.search);
                            }
                        } catch {}
                    }
                });
                return [...new Set(hrefs)];
            }, parsedOrigin);

            links.push(...discoveredLinks);
        } catch (error) {
            if (allScripts.length === 0 && allCookies.size === 0) {
                throw error;
            }
        } finally {
            await page.close();
        }

        return links;
    }

    private async researchUnknownCookies(
        cookies: DetectedCookie[],
        targetUrl: string
    ): Promise<void> {
        try {
            const researchEngine = ResearchEngine.getInstance();

            const unknownCookies = cookies
                .filter(cookie => !cookie.tracker)
                .map(cookie => ({
                    name: cookie.name,
                    domain: cookie.domain
                }));

            if (unknownCookies.length > 0) {
                console.log(`Found ${unknownCookies.length} unknown cookies for research:`,
                    unknownCookies.map(c => c.name).join(', '));

                await researchEngine.processUnknownCookies(unknownCookies, targetUrl);

                try {
                    const aiClient = new AIClient();
                    await aiClient.analyzeCookies(targetUrl, unknownCookies);
                } catch (aiErr) {
                    console.error('AI research failed:', aiErr);
                }
            }
        } catch (error) {
            console.error('Error in cookie research:', error);
        }
    }
}
