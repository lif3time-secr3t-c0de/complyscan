import crypto from 'crypto';
import pool from '../db';
import { logger } from '../utils/logger';

export interface ApiKeyRecord {
    id: string;
    user_id: string;
    key_hash: string;
    key_prefix: string;
    name: string;
    scopes: string[];
    rate_limit: number;
    enabled: boolean;
    last_used_at: Date | null;
    created_at: Date;
    expires_at: Date | null;
}

export class ApiKeyRepository {
    private useInMemory: boolean;
    private inMemoryKeys: Map<string, ApiKeyRecord> = new Map();

    constructor() {
        this.useInMemory = process.env.SKIP_DB === 'true';
    }

    async runMigrations(): Promise<void> {
        if (this.useInMemory) return;

        try {
            await pool.query(`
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
            logger.info('API keys table ensured');
        } catch (e) {
            logger.warn({ err: e }, 'API keys migration failed (non-fatal)');
        }
    }

    generateKey(): { rawKey: string; keyHash: string; keyPrefix: string } {
        const rawKey = `px_${crypto.randomBytes(24).toString('hex')}`;
        const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');
        const keyPrefix = rawKey.substring(0, 12) + '...';
        return { rawKey, keyHash, keyPrefix };
    }

    async create(userId: string, name: string): Promise<{ record: ApiKeyRecord; rawKey: string }> {
        const { rawKey, keyHash, keyPrefix } = this.generateKey();

        if (this.useInMemory) {
            const record: ApiKeyRecord = {
                id: crypto.randomUUID(),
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

        const result = await pool.query(
            `INSERT INTO api_keys (user_id, key_hash, key_prefix, name)
             VALUES ($1, $2, $3, $4) RETURNING *`,
            [userId, keyHash, keyPrefix, name]
        );
        return { record: result.rows[0], rawKey };
    }

    async findByHash(keyHash: string): Promise<ApiKeyRecord | null> {
        if (this.useInMemory) {
            return this.inMemoryKeys.get(keyHash) || null;
        }
        const result = await pool.query(
            'SELECT * FROM api_keys WHERE key_hash = $1 AND enabled = true',
            [keyHash]
        );
        return result.rows[0] || null;
    }

    async recordUsage(keyHash: string): Promise<void> {
        if (this.useInMemory) {
            const key = this.inMemoryKeys.get(keyHash);
            if (key) key.last_used_at = new Date();
            return;
        }
        await pool.query(
            'UPDATE api_keys SET last_used_at = NOW() WHERE key_hash = $1',
            [keyHash]
        );
    }

    async listByUser(userId: string): Promise<ApiKeyRecord[]> {
        if (this.useInMemory) {
            return Array.from(this.inMemoryKeys.values()).filter(k => k.user_id === userId);
        }
        const result = await pool.query(
            'SELECT * FROM api_keys WHERE user_id = $1 ORDER BY created_at DESC',
            [userId]
        );
        return result.rows;
    }

    async toggle(keyId: string, enabled: boolean): Promise<void> {
        if (this.useInMemory) {
            for (const key of this.inMemoryKeys.values()) {
                if (key.id === keyId) key.enabled = enabled;
            }
            return;
        }
        await pool.query('UPDATE api_keys SET enabled = $2 WHERE id = $1', [keyId, enabled]);
    }

    async delete(keyId: string): Promise<void> {
        if (this.useInMemory) {
            for (const [hash, key] of this.inMemoryKeys.entries()) {
                if (key.id === keyId) this.inMemoryKeys.delete(hash);
            }
            return;
        }
        await pool.query('DELETE FROM api_keys WHERE id = $1', [keyId]);
    }

    async deleteAllForUser(userId: string): Promise<void> {
        if (this.useInMemory) {
            for (const [hash, key] of this.inMemoryKeys.entries()) {
                if (key.user_id === userId) this.inMemoryKeys.delete(hash);
            }
            return;
        }
        await pool.query('DELETE FROM api_keys WHERE user_id = $1', [userId]);
    }
}
