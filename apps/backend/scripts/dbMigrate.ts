import fs from 'fs';
import path from 'path';
import pool from '../src/db';
import { ScanRepository } from '../src/data/scan_repo';

async function runSqlMigrations(dirPath: string): Promise<void> {
    if (!fs.existsSync(dirPath)) {
        console.log(`No SQL migration directory found at ${dirPath}, skipping file migrations.`);
        return;
    }

    const files = fs
        .readdirSync(dirPath)
        .filter((f) => f.toLowerCase().endsWith('.sql'))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    if (!files.length) {
        console.log('No SQL migration files found, skipping file migrations.');
        return;
    }

    for (const file of files) {
        const fullPath = path.join(dirPath, file);
        const sql = fs.readFileSync(fullPath, 'utf-8').trim();
        if (!sql) {
            console.log(`Skipping empty migration file: ${file}`);
            continue;
        }

        await pool.query(sql);
        console.log(`Applied SQL migration: ${file}`);
    }
}

async function run(): Promise<void> {
    const scanRepo = new ScanRepository();

    // Base runtime schema (scans + queue + research snapshot)
    await scanRepo.runMigrations();

    // Extended cookie research schema files
    const migrationsDir = path.join(process.cwd(), 'migrations');
    await runSqlMigrations(migrationsDir);

    console.log('Database migrations completed successfully.');
}

run()
    .catch((error) => {
        console.error('Database migration failed:', error instanceof Error ? error.message : error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await pool.end();
    });
