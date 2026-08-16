import { Pool } from 'pg';
import dotenv from 'dotenv';
import path from 'path';

// Prefer app-local .env, then fall back to monorepo root .env
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

let pool: Pool;

const poolBaseConfig = {
    max: parseInt(process.env.DB_MAX_CONNECTIONS || '20', 10),
    idleTimeoutMillis: parseInt(process.env.DB_IDLE_TIMEOUT || '30000', 10),
    connectionTimeoutMillis: parseInt(process.env.DB_CONNECTION_TIMEOUT || '5000', 10),
    keepAlive: true,
};

if (process.env.SKIP_DB === 'true') {
    // Minimal mock pool to allow the application to run without Postgres
    // This is intended for smoke tests and local runs where the DB is not available.
    // The mock returns empty result sets; code should handle empty results accordingly.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const mockPool: any = {
        query: async (text: string, params?: any[]) => ({ rows: [], rowCount: 0 }),
        connect: async () => ({ query: async () => ({ rows: [], rowCount: 0 }), release: () => {} }),
        on: () => {},
        end: async () => {},
    };
    pool = mockPool as unknown as Pool;
} else {
    pool = process.env.DATABASE_URL
        ? new Pool({
            connectionString: process.env.DATABASE_URL,
            ...poolBaseConfig,
        })
        : new Pool({
            ...poolBaseConfig,
            user: process.env.DB_USER || 'postgres',
            host: process.env.DB_HOST || 'postgres',
            database: process.env.DB_NAME || 'phoxsee',
            password: process.env.DB_PASSWORD || 'postgres',
            port: parseInt(process.env.DB_PORT || '5432'),
        });

    pool.on('error', (err) => {
        console.error('Unexpected error on idle client', err);
    });
}

export default pool;

export const query = (text: string, params?: any[]) => pool.query(text, params);

