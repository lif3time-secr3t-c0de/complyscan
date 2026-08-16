#!/usr/bin/env ts-node
import fs from 'fs';
import path from 'path';
import { chromium, Browser, BrowserContext, Page, Cookie } from 'playwright';

type HarvestCookie = {
    name: string;
    firstSeen: string;
    lastSeen: string;
    seenOn: Set<string>;
    domains: Set<string>;
    count: number;
};

type SerializableHarvestCookie = {
    name: string;
    firstSeen: string;
    lastSeen: string;
    seenOn: string[];
    domains: string[];
    count: number;
};

const INPUT_PATH = process.env.HARVEST_INPUT || path.join(process.cwd(), 'scripts', 'top10000.json');
const OUTPUT_PATH = process.env.HARVEST_OUTPUT || path.join(process.cwd(), 'scripts', 'harvested_cookies.json');
const FAIL_LOG_PATH = process.env.HARVEST_FAIL_LOG || path.join(process.cwd(), 'scripts', 'harvest_failures.log');
const TIMEOUT_MS = Number(process.env.HARVEST_TIMEOUT_MS || 10000);
const PROGRESS_EVERY = Number(process.env.HARVEST_PROGRESS_EVERY || 100);
const MAX_SITES = Number(process.env.HARVEST_MAX_SITES || 10000);
const HEADLESS = (process.env.HARVEST_HEADLESS || 'true').toLowerCase() !== 'false';
const SETTLE_MS = Number(process.env.HARVEST_SETTLE_MS || 1500);
const SITE_RETRIES = Math.max(1, Number(process.env.HARVEST_SITE_RETRIES || 2));
const BROWSER_RESTART_EVERY = Math.max(0, Number(process.env.HARVEST_BROWSER_RESTART_EVERY || 200));
const WAIT_UNTIL = (process.env.HARVEST_WAIT_UNTIL || 'domcontentloaded') as 'load' | 'domcontentloaded' | 'networkidle' | 'commit';

function ensureDirForFile(filePath: string): void {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function normalizeDomain(input: string): string {
    const s = (input || '').trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '');
    return s.split('/')[0].trim().toLowerCase();
}

function loadWebsites(filePath: string): string[] {
    if (!fs.existsSync(filePath)) {
        throw new Error(`Input file not found: ${filePath}. Add a JSON array of domains (e.g. ["example.com"]).`);
    }

    const raw = fs.readFileSync(filePath, 'utf-8').replace(/^\uFEFF/, '').trim();
    if (!raw) throw new Error(`Input file is empty: ${filePath}`);

    let sites: string[] = [];

    try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
            sites = parsed.map((x) => String(x));
        } else if (parsed && Array.isArray(parsed.websites)) {
            sites = parsed.websites.map((x: unknown) => String(x));
        } else {
            throw new Error('JSON must be an array or an object with a "websites" array');
        }
    } catch {
        // Fallback: newline-separated text/csv
        sites = raw
            .split(/\r?\n/)
            .map((line) => line.split(',')[0])
            .map((line) => line.trim())
            .filter(Boolean);
    }

    const unique = Array.from(new Set(sites.map(normalizeDomain).filter(Boolean)));
    return unique.slice(0, MAX_SITES);
}

function isBrowserClosedError(error: unknown): boolean {
    const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
    return (
        msg.includes('target page, context or browser has been closed') ||
        msg.includes('browser has been closed') ||
        msg.includes('browsercontext.close') ||
        msg.includes('context closed') ||
        msg.includes('page closed')
    );
}

async function safeClosePage(page: Page | null): Promise<void> {
    if (!page) return;
    try {
        await page.close();
    } catch {
        // ignore close errors during crash recovery
    }
}

async function safeCloseContext(context: BrowserContext | null): Promise<void> {
    if (!context) return;
    try {
        await context.close();
    } catch {
        // ignore close errors during crash recovery
    }
}

async function safeCloseBrowser(browser: Browser | null): Promise<void> {
    if (!browser) return;
    try {
        await browser.close();
    } catch {
        // ignore close errors during crash recovery
    }
}

async function launchBrowser(): Promise<Browser> {
    return chromium.launch({
        headless: HEADLESS,
        args: ['--disable-gpu', '--disable-software-rasterizer']
    });
}

function upsertCookie(map: Map<string, HarvestCookie>, cookie: Cookie, site: string): void {
    const key = cookie.name.trim().toLowerCase();
    if (!key) return;

    const now = new Date().toISOString();
    const domain = (cookie.domain || '').trim().toLowerCase();

    if (!map.has(key)) {
        map.set(key, {
            name: cookie.name,
            firstSeen: now,
            lastSeen: now,
            seenOn: new Set([site]),
            domains: new Set(domain ? [domain] : []),
            count: 1
        });
        return;
    }

    const existing = map.get(key)!;
    existing.lastSeen = now;
    existing.seenOn.add(site);
    if (domain) existing.domains.add(domain);
    existing.count += 1;
}

function serializeCookies(map: Map<string, HarvestCookie>): SerializableHarvestCookie[] {
    return Array.from(map.values())
        .map((cookie) => ({
            name: cookie.name,
            firstSeen: cookie.firstSeen,
            lastSeen: cookie.lastSeen,
            seenOn: Array.from(cookie.seenOn).sort(),
            domains: Array.from(cookie.domains).sort(),
            count: cookie.count
        }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function saveProgress(map: Map<string, HarvestCookie>, visited: number, total: number): void {
    ensureDirForFile(OUTPUT_PATH);
    const payload = {
        generatedAt: new Date().toISOString(),
        visited,
        total,
        uniqueCookies: map.size,
        cookies: serializeCookies(map)
    };
    fs.writeFileSync(OUTPUT_PATH, JSON.stringify(payload, null, 2), 'utf-8');
}

function appendFailure(site: string, error: unknown): void {
    ensureDirForFile(FAIL_LOG_PATH);
    const msg = error instanceof Error ? error.message : String(error);
    fs.appendFileSync(FAIL_LOG_PATH, `${new Date().toISOString()}\t${site}\t${msg}\n`, 'utf-8');
}

async function harvestCookies(): Promise<void> {
    const websites = loadWebsites(INPUT_PATH);
    if (websites.length === 0) throw new Error('No websites found in input file');

    console.log(`Starting cookie harvesting for ${websites.length} websites`);
    console.log(`Input: ${INPUT_PATH}`);
    console.log(`Output: ${OUTPUT_PATH}`);
    console.log(`Fail log: ${FAIL_LOG_PATH}`);

    let browser: Browser | null = await launchBrowser();
    const allCookies = new Map<string, HarvestCookie>();

    let visited = 0;
    let failed = 0;
    const start = Date.now();

    try {
        for (let i = 0; i < websites.length; i++) {
            const site = websites[i];
            const url = `https://${site}`;
            let siteSuccess = false;

            for (let attempt = 1; attempt <= SITE_RETRIES; attempt++) {
                process.stdout.write(`[${i + 1}/${websites.length}] Harvesting ${url} (try ${attempt}/${SITE_RETRIES}) ... `);

                let context: BrowserContext | null = null;
                let page: Page | null = null;
                try {
                    if (!browser || !browser.isConnected()) {
                        browser = await launchBrowser();
                    }

                    context = await browser.newContext({ ignoreHTTPSErrors: true });
                    page = await context.newPage();
                    await page.goto(url, { timeout: TIMEOUT_MS, waitUntil: WAIT_UNTIL });
                    if (SETTLE_MS > 0) {
                        await page.waitForTimeout(SETTLE_MS);
                    }

                    const cookies = await context.cookies();
                    for (const cookie of cookies) upsertCookie(allCookies, cookie, site);

                    visited += 1;
                    siteSuccess = true;
                    console.log(`ok (${cookies.length} cookies, ${allCookies.size} unique total)`);
                    break;
                } catch (error) {
                    const msg = error instanceof Error ? error.message : String(error);
                    const shouldRecoverBrowser = isBrowserClosedError(error);

                    if (shouldRecoverBrowser) {
                        await safeCloseBrowser(browser);
                        browser = null;
                    }

                    if (attempt >= SITE_RETRIES) {
                        failed += 1;
                        appendFailure(site, error);
                        console.log(`failed (${msg})`);
                    } else {
                        console.log(`retrying (${msg})`);
                    }
                } finally {
                    await safeClosePage(page);
                    await safeCloseContext(context);
                }
            }

            if (!siteSuccess && browser && !browser.isConnected()) {
                await safeCloseBrowser(browser);
                browser = null;
            }

            if (BROWSER_RESTART_EVERY > 0 && (i + 1) % BROWSER_RESTART_EVERY === 0) {
                await safeCloseBrowser(browser);
                browser = null;
                console.log(`Browser recycled at ${i + 1}/${websites.length}`);
            }

            if ((i + 1) % PROGRESS_EVERY === 0) {
                saveProgress(allCookies, visited, websites.length);
                console.log(`Checkpoint saved at ${i + 1}/${websites.length} sites`);
            }
        }
    } finally {
        await safeCloseBrowser(browser);
    }

    saveProgress(allCookies, visited, websites.length);

    const elapsedSec = Math.round((Date.now() - start) / 1000);
    console.log(`Done in ${elapsedSec}s`);
    console.log(`Visited: ${visited}, Failed: ${failed}`);
    console.log(`Unique cookies found: ${allCookies.size}`);
    console.log(`Results saved to: ${OUTPUT_PATH}`);
}

harvestCookies().catch((error) => {
    console.error('Harvester crashed:', error);
    process.exit(1);
});
