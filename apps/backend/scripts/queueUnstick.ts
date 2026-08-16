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

async function run() {
    const timeoutMs = Number(process.env.QUEUE_UNSTICK_TIMEOUT_MS || 5000);
    const [{ scanQueue }, { redisConnection }] = await Promise.all([
        import('../src/queue/scan.queue'),
        import('../src/queue/redis.config')
    ]);

    const graceMs = Number(process.env.QUEUE_UNSTICK_GRACE_MS || 0);

    console.log('=== PHOXSEE QUEUE UNSTICK ===');
    console.log(`Queue: ${scanQueue.name}`);
    console.log(`Active clean grace (ms): ${graceMs}`);
    console.log(`Timeout: ${timeoutMs}ms`);

    const before = await withTimeout(scanQueue.getJobCounts(), timeoutMs, 'Queue count (before)');
    console.log('Before:', before);

    const cleaned = await withTimeout(scanQueue.clean(graceMs, 'active'), timeoutMs, 'Queue clean');
    console.log(`Cleaned active jobs: ${cleaned.length}`);

    const after = await withTimeout(scanQueue.getJobCounts(), timeoutMs, 'Queue count (after)');
    console.log('After:', after);

    try { await withTimeout(scanQueue.close(), timeoutMs, 'Queue close'); } catch {}
    try { redisConnection.disconnect(); } catch {}
}

run().catch(async (err) => {
    console.error('Queue unstick failed:', err);
    process.exit(1);
});
