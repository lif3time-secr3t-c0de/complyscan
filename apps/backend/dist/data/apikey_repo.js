"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ApiKeyRepository = void 0;
const crypto_1 = __importDefault(require("crypto"));
const db_1 = __importDefault(require("../db"));
const logger_1 = require("../utils/logger");
class ApiKeyRepository {
    constructor() {
        this.inMemoryKeys = new Map();
        this.useInMemory = process.env.SKIP_DB === 'true';
    }
    async runMigrations() {
        if (this.useInMemory)
            return;
        try {
            await db_1.default.query(`
                CREATE TABLE IF NOT EXISTS api_keys (
                    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
                    user_id VARCHAR(255) NOT NULL,
                    key_hash VARCHAR(255) NOT NULL UNIQUE,
                    key_prefix VARCHAR(16) NOT NULL,
                    name VARCHAR(255) NOT NULL,
                    scopes JSONB DEFAULT '["scan:read","scan:write"]',
                    rate_limit INTEGER DEFAULT 100,
                    enabled BOOLEAN DEFAULT true,
                    last_used_at TIMESTAMP WITH TIME ZONE,
                    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                    expires_at TIMESTAMP WITH TIME ZONE
                );
                CREATE INDEX IF NOT EXISTS idx_api_keys_hash ON api_keys(key_hash);
                CREATE INDEX IF NOT EXISTS idx_api_keys_user ON api_keys(user_id);
            `);
            logger_1.logger.info('API keys table ensured');
        }
        catch (e) {
            logger_1.logger.warn({ err: e }, 'API keys migration failed (non-fatal)');
        }
    }
    generateKey() {
        const rawKey = `px_${crypto_1.default.randomBytes(24).toString('hex')}`;
        const keyHash = crypto_1.default.createHash('sha256').update(rawKey).digest('hex');
        const keyPrefix = rawKey.substring(0, 12) + '...';
        return { rawKey, keyHash, keyPrefix };
    }
    async create(userId, name) {
        const { rawKey, keyHash, keyPrefix } = this.generateKey();
        if (this.useInMemory) {
            const record = {
                id: crypto_1.default.randomUUID(),
                user_id: userId,
                key_hash: keyHash,
                key_prefix: keyPrefix,
                name,
                scopes: ['scan:read', 'scan:write'],
                rate_limit: 100,
                enabled: true,
                last_used_at: null,
                created_at: new Date(),
                expires_at: null,
            };
            this.inMemoryKeys.set(keyHash, record);
            return { record, rawKey };
        }
        const result = await db_1.default.query(`INSERT INTO api_keys (user_id, key_hash, key_prefix, name)
             VALUES ($1, $2, $3, $4) RETURNING *`, [userId, keyHash, keyPrefix, name]);
        return { record: result.rows[0], rawKey };
    }
    async findByHash(keyHash) {
        if (this.useInMemory) {
            return this.inMemoryKeys.get(keyHash) || null;
        }
        const result = await db_1.default.query('SELECT * FROM api_keys WHERE key_hash = $1 AND enabled = true', [keyHash]);
        return result.rows[0] || null;
    }
    async recordUsage(keyHash) {
        if (this.useInMemory) {
            const key = this.inMemoryKeys.get(keyHash);
            if (key)
                key.last_used_at = new Date();
            return;
        }
        await db_1.default.query('UPDATE api_keys SET last_used_at = NOW() WHERE key_hash = $1', [keyHash]);
    }
    async listByUser(userId) {
        if (this.useInMemory) {
            return Array.from(this.inMemoryKeys.values()).filter(k => k.user_id === userId);
        }
        const result = await db_1.default.query('SELECT * FROM api_keys WHERE user_id = $1 ORDER BY created_at DESC', [userId]);
        return result.rows;
    }
    async toggle(keyId, enabled) {
        if (this.useInMemory) {
            for (const key of this.inMemoryKeys.values()) {
                if (key.id === keyId)
                    key.enabled = enabled;
            }
            return;
        }
        await db_1.default.query('UPDATE api_keys SET enabled = $2 WHERE id = $1', [keyId, enabled]);
    }
    async delete(keyId) {
        if (this.useInMemory) {
            for (const [hash, key] of this.inMemoryKeys.entries()) {
                if (key.id === keyId)
                    this.inMemoryKeys.delete(hash);
            }
            return;
        }
        await db_1.default.query('DELETE FROM api_keys WHERE id = $1', [keyId]);
    }
    async deleteAllForUser(userId) {
        if (this.useInMemory) {
            for (const [hash, key] of this.inMemoryKeys.entries()) {
                if (key.user_id === userId)
                    this.inMemoryKeys.delete(hash);
            }
            return;
        }
        await db_1.default.query('DELETE FROM api_keys WHERE user_id = $1', [userId]);
    }
}
exports.ApiKeyRepository = ApiKeyRepository;
