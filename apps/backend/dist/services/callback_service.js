"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CallbackService = void 0;
const crypto_1 = __importDefault(require("crypto"));
const logger_1 = require("../utils/logger");
class CallbackService {
    constructor() {
        this.maxRetries = 3;
        this.retryDelayMs = 2000;
    }
    async deliver(callbackUrl, payload, signingSecret) {
        const body = JSON.stringify(payload);
        const signature = crypto_1.default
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
                    logger_1.logger.info({ callbackUrl, scanId: payload.scanId, attempt, status: response.status }, 'Callback delivered successfully');
                    return { success: true, attempts: attempt };
                }
                logger_1.logger.warn({ callbackUrl, scanId: payload.scanId, attempt, status: response.status }, 'Callback delivery failed with non-OK status');
            }
            catch (error) {
                const msg = error instanceof Error ? error.message : String(error);
                logger_1.logger.warn({ callbackUrl, scanId: payload.scanId, attempt, error: msg }, 'Callback delivery attempt failed');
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
    static verifySignature(payload, signatureHeader, secret) {
        const expected = crypto_1.default
            .createHmac('sha256', secret)
            .update(payload)
            .digest('hex');
        const received = signatureHeader.replace('sha256=', '');
        try {
            return crypto_1.default.timingSafeEqual(Buffer.from(expected), Buffer.from(received));
        }
        catch {
            return false;
        }
    }
}
exports.CallbackService = CallbackService;
