"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.query = exports.closeDatabase = exports.checkDatabaseHealth = exports.pool = void 0;
const pg_1 = require("pg");
const dbConfig = {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432'),
    database: process.env.DB_NAME || 'phoxsee',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    max: parseInt(process.env.DB_MAX_CONNECTIONS || '20'),
    idleTimeoutMillis: parseInt(process.env.DB_IDLE_TIMEOUT || '30000'),
    connectionTimeoutMillis: parseInt(process.env.DB_CONNECTION_TIMEOUT || '2000'),
};
exports.pool = new pg_1.Pool(dbConfig);
// Database connection health check
const checkDatabaseHealth = async () => {
    try {
        const client = await exports.pool.connect();
        await client.query('SELECT 1');
        client.release();
        return true;
    }
    catch (error) {
        console.error('Database health check failed:', error);
        return false;
    }
};
exports.checkDatabaseHealth = checkDatabaseHealth;
// Graceful shutdown
const closeDatabase = async () => {
    try {
        await exports.pool.end();
        console.log('Database connection pool closed');
    }
    catch (error) {
        console.error('Error closing database pool:', error);
    }
};
exports.closeDatabase = closeDatabase;
// Query helper function
const query = async (text, params) => {
    try {
        const result = await exports.pool.query(text, params);
        return result;
    }
    catch (error) {
        console.error('Database query error:', error);
        throw error;
    }
};
exports.query = query;
