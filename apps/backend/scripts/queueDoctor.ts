import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => {
            reject(new Error(`${label} timed out after ${timeoutMs}ms`));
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

function maskDb(url: string): string {
    try {
        const parsed = new URL(url);
        parsed.password = parsed.password ? '***' : '';
        return parsed.toString();
    } catch {
        return url;
    }
}

function maskRedis(url: string): string {
    try {
        const parsed = new URL(url);
        parsed.password = parsed.password ? '***' : '';
        return parsed.toString();
    } catch {
        return url;
    }
}

async function run() {
    const timeoutMs = Number(process.env.QUEUE_DOCTOR_TIMEOUT_MS || 5000);
    const [
        { default: pool },
        { scanQueue },
        { redisConfig, redisConnection }
    ] = await Promise.all([
        import('../src/db'),
        import('../src/queue/scan.queue'),
        import('../src/queue/redis.config')
    ]);

    const dbUrl = process.env.DATABASE_URL || '';
    const redisUrl = redisConfig.url;

    console.log('=== PHOXSEE QUEUE DOCTOR ===');
    console.log(`Queue Name: ${scanQueue.name}`);
    console.log(`Redis URL:  ${maskRedis(redisUrl)}`);
    console.log(`DB URL:     ${maskDb(dbUrl) || '(DB vars mode)'}`);
    console.log(`Timeout:    ${timeoutMs}ms`);

    try {
        const pong = await withTimeout(redisConnection.ping(), timeoutMs, 'Redis ping');
        console.log(`Redis Ping: ${pong}`);
    } catch (err: any) {
        console.log(`Redis Ping: FAILED - ${err?.message || String(err)}`);
    }

    try {
        await withTimeout(pool.query('SELECT 1'), timeoutMs, 'DB check');
        console.log('DB Check:   OK');
    } catch (err: any) {
        console.log(`DB Check:   FAILED - ${err?.message || String(err)}`);
    }

    try {
        const counts = await withTimeout(scanQueue.getJobCounts(), timeoutMs, 'Queue counts');
        console.log('Queue Counts:', counts);
    } catch (err: any) {
        console.log(`Queue Check: FAILED - ${err?.message || String(err)}`);
    }

    try { await withTimeout(scanQueue.close(), timeoutMs, 'Queue close'); } catch {}
    try { redisConnection.disconnect(); } catch {}
    try { await withTimeout(pool.end(), timeoutMs, 'DB close'); } catch {}
}

run().catch(async (err) => {
    console.error('Queue doctor failed:', err);
    process.exit(1);
});
