import crypto from 'crypto';
import { logger } from '../utils/logger';

export interface CallbackPayload {
    scanId: string;
    url: string;
    status: string;
    riskScore: number;
    riskLevel: string;
    violations: any[];
    pagesScanned: number;
    financialBlock?: any;
    buildGate?: {
        passed: boolean;
        threshold: number;
        score: number;
        message: string;
    };
    timestamp: string;
}

export class CallbackService {
    private maxRetries = 3;
    private retryDelayMs = 2000;

    async deliver(
        callbackUrl: string,
        payload: CallbackPayload,
        signingSecret: string
    ): Promise<{ success: boolean; attempts: number; lastError?: string }> {
        const body = JSON.stringify(payload);
        const signature = crypto
            .createHmac('sha256', signingSecret)
            .update(body)
            .digest('hex');

        for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
            try {
                const response = await fetch(callbackUrl, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Phoxsee-Signature': `sha256=${signature}`,
                        'X-Phoxsee-Scan-Id': payload.scanId,
                        'X-Phoxsee-Timestamp': payload.timestamp,
                    },
                    body,
                    signal: AbortSignal.timeout(15000),
                });

                if (response.ok) {
                    logger.info(
                        { callbackUrl, scanId: payload.scanId, attempt, status: response.status },
                        'Callback delivered successfully'
                    );
                    return { success: true, attempts: attempt };
                }

                logger.warn(
                    { callbackUrl, scanId: payload.scanId, attempt, status: response.status },
                    'Callback delivery failed with non-OK status'
                );
            } catch (error) {
                const msg = error instanceof Error ? error.message : String(error);
                logger.warn(
                    { callbackUrl, scanId: payload.scanId, attempt, error: msg },
                    'Callback delivery attempt failed'
                );

                if (attempt < this.maxRetries) {
                    await new Promise(r => setTimeout(r, this.retryDelayMs * attempt));
                }
            }
        }

        return {
            success: false,
            attempts: this.maxRetries,
            lastError: 'All retry attempts exhausted',
        };
    }

    static verifySignature(
        payload: string,
        signatureHeader: string,
        secret: string
    ): boolean {
        const expected = crypto
            .createHmac('sha256', secret)
            .update(payload)
            .digest('hex');
        const received = signatureHeader.replace('sha256=', '');
        try {
            return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(received));
        } catch {
            return false;
        }
    }
}
