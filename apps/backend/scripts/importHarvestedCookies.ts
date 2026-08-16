import fs from 'fs';
import path from 'path';
import pool from '../src/db';

type HarvestCookieRow = {
    name: string;
    count?: number;
    domains?: string[];
    seenOn?: string[];
};

type HarvestPayload = {
    cookies?: HarvestCookieRow[];
};

const NAME_MAX = 255;
const DOMAIN_MAX = 255;
const URL_MAX = 500;

async function tableExists(tableName: string): Promise<boolean> {
    const result = await pool.query(
        `SELECT to_regclass($1) IS NOT NULL AS exists`,
        [`public.${tableName}`]
    );
    return Boolean(result.rows[0]?.exists);
}

async function columnExists(tableName: string, columnName: string): Promise<boolean> {
    const result = await pool.query(
        `SELECT 1
         FROM information_schema.columns
         WHERE table_schema = 'public'
           AND table_name = $1
           AND column_name = $2
         LIMIT 1`,
        [tableName, columnName]
    );
    return (result.rowCount || 0) > 0;
}

function normalizeCookieRows(input: unknown): HarvestCookieRow[] {
    if (Array.isArray(input)) return input as HarvestCookieRow[];
    if (input && typeof input === 'object') {
        const payload = input as HarvestPayload;
        if (Array.isArray(payload.cookies)) return payload.cookies;
    }
    return [];
}

function dedupeStrings(values?: string[]): string[] {
    return Array.from(new Set((values || []).map((v) => (v || '').trim()).filter(Boolean)));
}

function truncate(value: string, maxLen: number): string {
    if (value.length <= maxLen) return value;
    return value.slice(0, maxLen);
}

async function upsertSignature(cookie: HarvestCookieRow): Promise<void> {
    const name = truncate((cookie.name || '').trim(), NAME_MAX);
    const occurrences = Math.max(1, Number(cookie.count || 1));

    if (!name) return;

    await pool.query(
        `INSERT INTO cookie_signatures
         (name, company, category, verification_status, first_seen, times_seen, confidence)
         VALUES ($1, 'Unknown', 'Unknown', 'unverified', NOW(), $2, 0)
         ON CONFLICT (name)
         DO UPDATE SET
           times_seen = cookie_signatures.times_seen + EXCLUDED.times_seen`,
        [name, occurrences]
    );
}

async function insertSightings(cookie: HarvestCookieRow): Promise<number> {
    const name = truncate((cookie.name || '').trim(), NAME_MAX);
    if (!name) return 0;

    const domains = dedupeStrings(cookie.domains).map((d) => truncate(d, DOMAIN_MAX));
    const sites = dedupeStrings(cookie.seenOn);
    const website = sites[0] ? truncate(`https://${sites[0]}`, URL_MAX) : null;
    const rows = domains.length ? domains : ['unknown'];
    let inserted = 0;

    for (const domain of rows) {
        await pool.query(
            `INSERT INTO cookie_sightings (cookie_name, domain, website_url, harvest_date, needs_research)
             VALUES ($1, $2, $3, NOW(), true)`,
            [name, domain, website]
        );
        inserted += 1;
    }

    return inserted;
}

async function upsertResearchQueue(cookie: HarvestCookieRow, statusColumn: 'research_status' | 'status'): Promise<number> {
    const name = truncate((cookie.name || '').trim(), NAME_MAX);
    if (!name) return 0;

    const occurrences = Math.max(1, Number(cookie.count || 1));
    const domains = dedupeStrings(cookie.domains).map((d) => truncate(d, DOMAIN_MAX));
    const domainPattern = domains[0] || 'unknown';
    const hasUpdatedAt = await columnExists('cookie_research_queue', 'updated_at');
    const hasAutoConfidence = await columnExists('cookie_research_queue', 'auto_confidence');
    const hasResearchNotes = await columnExists('cookie_research_queue', 'research_notes');

    const updateParts = [
        `occurrences = COALESCE(occurrences, 0) + $3`,
        `last_seen = NOW()`,
        `${statusColumn} = 'pending'`
    ];
    if (hasUpdatedAt) updateParts.push(`updated_at = NOW()`);

    const updated = await pool.query(
        `UPDATE cookie_research_queue
         SET ${updateParts.join(', ')}
         WHERE cookie_name = $1 AND domain_pattern = $2`,
        [name, domainPattern, occurrences]
    );

    if ((updated.rowCount || 0) > 0) return 0;

    const columns = [
        'cookie_name',
        'domain_pattern',
        'first_seen',
        'last_seen',
        'occurrences',
        statusColumn
    ];
    const values: Array<string | number> = [name, domainPattern, occurrences];
    const placeholders = ['$1', '$2', 'NOW()', 'NOW()', '$3', `'pending'`];

    if (hasAutoConfidence) {
        columns.push('auto_confidence');
        placeholders.push('0');
    }

    if (hasResearchNotes) {
        columns.push('research_notes');
        placeholders.push(`'{}'::jsonb`);
    }

    await pool.query(
        `INSERT INTO cookie_research_queue (${columns.join(', ')})
         VALUES (${placeholders.join(', ')})`,
        values
    );

    return 1;
}

async function resolveStatusColumn(): Promise<'research_status' | 'status'> {
    if (await columnExists('cookie_research_queue', 'research_status')) return 'research_status';
    if (await columnExists('cookie_research_queue', 'status')) return 'status';
    throw new Error('cookie_research_queue missing status column (research_status or status)');
}

async function run(): Promise<void> {
    const inputPath = process.env.HARVEST_OUTPUT ||
        process.env.HARVEST_FILE ||
        path.join(process.cwd(), 'scripts', 'harvested_cookies.json');

    if (!fs.existsSync(inputPath)) {
        throw new Error(`Harvest file not found: ${inputPath}`);
    }

    const raw = fs.readFileSync(inputPath, 'utf-8');
    const parsed = JSON.parse(raw);
    const cookies = normalizeCookieRows(parsed);
    if (!cookies.length) {
        console.log('No cookies found in harvest file.');
        return;
    }

    const requiredTables = ['cookie_signatures', 'cookie_sightings', 'cookie_research_queue'];
    for (const table of requiredTables) {
        if (!(await tableExists(table))) {
            throw new Error(`Missing required table: ${table}`);
        }
    }

    const statusColumn = await resolveStatusColumn();

    let imported = 0;
    let signaturesTouched = 0;
    let sightingsInserted = 0;
    let queuedInserted = 0;

    for (const cookie of cookies) {
        const name = truncate((cookie.name || '').trim(), NAME_MAX);
        if (!name) continue;

        await upsertSignature(cookie);
        signaturesTouched += 1;
        sightingsInserted += await insertSightings(cookie);
        queuedInserted += await upsertResearchQueue(cookie, statusColumn);
        imported += 1;
    }

    console.log('\nHARVEST IMPORT');
    console.log('==============');
    console.log(`Input file          : ${inputPath}`);
    console.log(`Cookies imported    : ${imported}`);
    console.log(`Signatures touched  : ${signaturesTouched}`);
    console.log(`Sightings inserted  : ${sightingsInserted}`);
    console.log(`Queue rows inserted : ${queuedInserted}`);
    console.log(`Queue status column : ${statusColumn}`);
    console.log('==============\n');
}

run()
    .catch((error) => {
        console.error('Failed to import harvested cookies:', error instanceof Error ? error.message : error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await pool.end();
    });
