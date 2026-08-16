"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.query = void 0;
const pg_1 = require("pg");
const dotenv_1 = __importDefault(require("dotenv"));
const path_1 = __importDefault(require("path"));
// Prefer app-local .env, then fall back to monorepo root .env
dotenv_1.default.config({ path: path_1.default.resolve(process.cwd(), '.env') });
dotenv_1.default.config({ path: path_1.default.resolve(process.cwd(), '../../.env') });
let pool;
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
    const mockPool = {
        query: async (text, params) => ({ rows: [], rowCount: 0 }),
        connect: async () => ({ query: async () => ({ rows: [], rowCount: 0 }), release: () => { } }),
        on: () => { },
        end: async () => { },
    };
    pool = mockPool;
}
else {
    pool = process.env.DATABASE_URL
        ? new pg_1.Pool({
            connectionString: process.env.DATABASE_URL,
            ...poolBaseConfig,
        })
        : new pg_1.Pool({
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
exports.default = pool;
const query = (text, params) => pool.query(text, params);
exports.query = query;
