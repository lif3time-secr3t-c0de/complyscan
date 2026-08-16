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

async function showStats(): Promise<void> {
    const hasSignatures = await tableExists('cookie_signatures');
    const hasSightings = await tableExists('cookie_sightings');
    const hasQueue = await tableExists('cookie_research_queue');
    const hasPatterns = await tableExists('cookie_patterns');

    const verified = hasSignatures
        ? await countQuery(`SELECT COUNT(*)::int AS count FROM cookie_signatures WHERE verification_status = 'verified'`)
        : 0;

    const unverified = hasSignatures
        ? await countQuery(`SELECT COUNT(*)::int AS count FROM cookie_signatures WHERE verification_status = 'unverified'`)
        : 0;

    const sightings = hasSightings
        ? await countQuery(`SELECT COUNT(*)::int AS count FROM cookie_sightings`)
        : 0;

    const pendingResearch = await (async () => {
        if (!hasQueue) return 0;

        if (await columnExists('cookie_research_queue', 'research_status')) {
            return countQuery(
                `SELECT COUNT(*)::int AS count
                 FROM cookie_research_queue
                 WHERE research_status = 'pending'`
            );
        }

        if (await columnExists('cookie_research_queue', 'status')) {
            return countQuery(
                `SELECT COUNT(*)::int AS count
                 FROM cookie_research_queue
                 WHERE status = 'pending'`
            );
        }

        return 0;
    })();

    const patterns = hasPatterns
        ? await countQuery(`SELECT COUNT(*)::int AS count FROM cookie_patterns`)
        : 0;

    console.log('\nCOOKIE DATABASE STATS');
    console.log('=====================');
    console.log(`Verified cookies : ${verified}`);
    console.log(`Unverified       : ${unverified}`);
    console.log(`Total sightings  : ${sightings}`);
    console.log(`Pending research : ${pendingResearch}`);
    console.log(`Active patterns  : ${patterns}`);
    console.log('=====================\n');

    if (!hasSignatures) {
        console.log('cookie_signatures table is missing, skipping company ranking.');
        return;
    }

    const companies = await pool.query(
        `SELECT company, COUNT(*)::int AS count
         FROM cookie_signatures
         WHERE COALESCE(company, 'Unknown') <> 'Unknown'
           AND verification_status = 'verified'
         GROUP BY company
         ORDER BY COUNT(*) DESC
         LIMIT 10`
    );

    console.log('TOP COMPANIES:');
    if (!companies.rows.length) {
        console.log('  none');
        return;
    }

    for (const row of companies.rows) {
        console.log(`  ${row.company}: ${row.count} cookies`);
    }
}

showStats()
    .catch((error) => {
        console.error('Failed to read cookie stats:', error instanceof Error ? error.message : error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await pool.end();
    });
