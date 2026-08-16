import { chromium, Browser, BrowserContext } from 'playwright';

export class BrowserPool {
    private browser: Browser | null = null;
    private activeContexts: Set<BrowserContext> = new Set();
    private maxContexts = Number(process.env.BROWSER_MAX_CONTEXTS || 5);

    private static instance: BrowserPool;

    private constructor() { }

    private async withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
        return new Promise<T>((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs);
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

    public static getInstance(): BrowserPool {
        if (!BrowserPool.instance) {
            BrowserPool.instance = new BrowserPool();
        }
        return BrowserPool.instance;
    }

    async getBrowser(): Promise<Browser> {
        if (!this.browser || !this.browser.isConnected()) {
            console.log('Launching Chromium...');
            this.browser = await chromium.launch({
                headless: true,
                timeout: 30000,
                channel: 'chrome',
                args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu']
            });
            console.log('Chromium launched successfully.');
        }
        return this.browser;
    }

    async createContext(): Promise<BrowserContext> {
        if (this.activeContexts.size >= this.maxContexts) {
            throw new Error('Browser pool at maximum capacity. Please wait.');
        }

        const browser = await this.getBrowser();
        const context = await this.withTimeout(
            browser.newContext({
                userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                viewport: { width: 1280, height: 720 }
            }),
            15000,
            'Create browser context'
        );

        this.activeContexts.add(context);
        console.log(`New browser context created. Active: ${this.activeContexts.size}`);

        return context;
    }

    async releaseContext(context: BrowserContext) {
        try {
            await this.withTimeout(context.close(), 10000, 'Close browser context');
        } catch (error) {
            console.warn('Context close warning:', error);
        }
        this.activeContexts.delete(context);
        console.log(`Browser context released. Active: ${this.activeContexts.size}`);

        // Keep browser warm for worker throughput.
    }

    async cleanup() {
        for (const context of this.activeContexts) {
            try {
                await this.withTimeout(context.close(), 10000, 'Cleanup context close');
            } catch (error) {
                console.warn('Cleanup context close warning:', error);
            }
        }
        this.activeContexts.clear();
        if (this.browser) {
            try {
                await this.withTimeout(this.browser.close(), 10000, 'Browser close');
            } catch (error) {
                console.warn('Browser close warning:', error);
            }
            this.browser = null;
        }
    }

    getPoolStats() {
        return {
            activeContexts: this.activeContexts.size,
            maxContexts: this.maxContexts,
            browserRunning: !!this.browser
        };
    }
}
