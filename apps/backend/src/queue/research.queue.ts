import Queue from 'bull';
import { redisConfig } from './redis.config';
import { logger } from '../utils/logger';

export interface CookieResearchJobData {
    cookieName: string;
    discoveredAt: string;
}

export const researchQueue = new Queue<CookieResearchJobData>('cookie-research', redisConfig.url, {
    defaultJobOptions: {
        attempts: 3,
        backoff: {
            type: 'exponential',
            delay: 3000
        },
        removeOnComplete: true,
        timeout: 180000 // 3 minutes
    }
});

export async function queueForResearch(cookieName: string): Promise<void> {
    const normalized = (cookieName || '').trim();
    if (!normalized) return;

    await researchQueue.add(
        {
            cookieName: normalized,
            discoveredAt: new Date().toISOString()
        },
        {
            jobId: `cookie:${normalized.toLowerCase()}`
        }
    );
}

researchQueue.on('error', (err: any) => {
    logger.error({ err }, 'Research queue error');
});
