import pool from '../src/db';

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

async function countQuery(query: string): Promise<number> {
    const result = await pool.query(query);
    return Number(result.rows[0]?.count || 0);
}

async function verifyDatabase(): Promise<void> {
    const requiredTables = [
        'cookie_signatures',
        'cookie_sightings',
        'cookie_patterns',
        'cookie_research',
        'cookie_research_queue'
    ];

    const missingTables: string[] = [];
    for (const table of requiredTables) {
        if (!(await tableExists(table))) {
            missingTables.push(table);
        }
    }

    if (missingTables.length) {
        console.error('Missing required tables:');
        for (const table of missingTables) {
            console.error(`  - ${table}`);
        }
        throw new Error('Database verification failed');
    }

    const hasResearchStatus = await columnExists('cookie_research_queue', 'research_status');
    const hasLegacyStatus = await columnExists('cookie_research_queue', 'status');
    if (!hasResearchStatus && !hasLegacyStatus) {
        throw new Error('cookie_research_queue is missing status column (research_status or status)');
    }

    const totalSignatures = await countQuery(`SELECT COUNT(*)::int AS count FROM cookie_signatures`);
    const verified = await countQuery(
        `SELECT COUNT(*)::int AS count FROM cookie_signatures WHERE verification_status = 'verified'`
    );
    const lowConfidence = await countQuery(
        `SELECT COUNT(*)::int AS count FROM cookie_signatures WHERE COALESCE(confidence, 0) < 30`
    );
    const orphanSightings = await countQuery(
        `SELECT COUNT(*)::int AS count
         FROM cookie_sightings s
         LEFT JOIN cookie_signatures cs ON cs.name = s.cookie_name
         WHERE cs.name IS NULL`
    );

    console.log('\nDATABASE VERIFICATION');
    console.log('=====================');
    console.log('Schema: OK');
    console.log(`cookie_signatures total   : ${totalSignatures}`);
    console.log(`cookie_signatures verified: ${verified}`);
    console.log(`low-confidence signatures : ${lowConfidence}`);
    console.log(`sightings without match   : ${orphanSightings}`);
    console.log(`queue status column       : ${hasResearchStatus ? 'research_status' : 'status'}`);
    console.log('=====================\n');
}

verifyDatabase()
    .catch((error) => {
        console.error(error instanceof Error ? error.message : error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await pool.end();
    });
