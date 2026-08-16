import pool from '../src/db';
import { PatternGenerator, GeneratedPattern } from '../src/services/patternGenerator.service';

type CookieNameRow = { name: string };

async function tableExists(tableName: string): Promise<boolean> {
    const result = await pool.query(
        `SELECT to_regclass($1) IS NOT NULL AS exists`,
        [`public.${tableName}`]
    );
    return Boolean(result.rows[0]?.exists);
}

function inferCategory(pattern: GeneratedPattern): string {
    const sample = `${pattern.pattern} ${pattern.examples.join(' ')}`.toLowerCase();
    if (/(ga|gid|hj|mixpanel|amplitude|analytics)/.test(sample)) return 'analytics';
    if (/(fb|gcl|doubleclick|ad|pixel|ttwid|marketing)/.test(sample)) return 'advertising';
    if (/(session|auth|csrf|token|secure|cf_)/.test(sample)) return 'necessary';
    return 'unknown';
}

async function loadCookieNames(): Promise<string[]> {
    const names = new Set<string>();
    const minSightingsForPattern = Number(process.env.PATTERN_MIN_SIGHTINGS || 3);

    if (await tableExists('cookie_signatures')) {
        const verified = await pool.query<CookieNameRow>(
            `SELECT DISTINCT name
             FROM cookie_signatures
             WHERE verification_status = 'verified'
               AND name IS NOT NULL
               AND name <> ''`
        );

        if (verified.rows.length > 0) {
            for (const row of verified.rows) names.add(row.name.trim());
        } else {
            const fallbackAll = await pool.query<CookieNameRow>(
                `SELECT DISTINCT name
                 FROM cookie_signatures
                 WHERE name IS NOT NULL
                   AND name <> ''`
            );
            for (const row of fallbackAll.rows) names.add(row.name.trim());
        }
    }

    if (await tableExists('cookie_sightings')) {
        const sighted = await pool.query<CookieNameRow>(
            `SELECT cookie_name AS name
             FROM cookie_sightings
             WHERE cookie_name IS NOT NULL
               AND cookie_name <> ''
             GROUP BY cookie_name
             HAVING COUNT(*) >= $1`,
            [minSightingsForPattern]
        );
        for (const row of sighted.rows) names.add(row.name.trim());
    }

    return Array.from(names).filter(Boolean);
}

async function upsertPattern(pattern: GeneratedPattern): Promise<'inserted' | 'updated'> {
    const category = inferCategory(pattern);
    const description = `Auto-generated ${pattern.source} family pattern from ${pattern.examples.length} examples`;

    const existing = await pool.query(
        `UPDATE cookie_patterns
         SET company = $2,
             category = $3,
             description = $4,
             examples = $5,
             confidence = GREATEST(COALESCE(confidence, 0), $6)
         WHERE pattern = $1
         RETURNING id`,
        [
            pattern.pattern,
            pattern.company,
            category,
            description,
            pattern.examples,
            pattern.confidence
        ]
    );

    if ((existing.rowCount || 0) > 0) {
        return 'updated';
    }

    await pool.query(
        `INSERT INTO cookie_patterns (pattern, company, category, description, examples, confidence)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
            pattern.pattern,
            pattern.company,
            category,
            description,
            pattern.examples,
            pattern.confidence
        ]
    );

    return 'inserted';
}

async function run(): Promise<void> {
    if (!(await tableExists('cookie_patterns'))) {
        throw new Error('cookie_patterns table is missing. Run migrations first.');
    }

    const cookieNames = await loadCookieNames();
    if (cookieNames.length < 4) {
        console.log('Not enough cookie names to generate patterns (need at least 4).');
        return;
    }

    const generator = new PatternGenerator();
    const generated = generator.generatePatterns(cookieNames);
    if (!generated.length) {
        console.log('No patterns generated from current cookie names.');
        return;
    }

    let inserted = 0;
    let updated = 0;

    for (const pattern of generated) {
        const result = await upsertPattern(pattern);
        if (result === 'inserted') inserted += 1;
        else updated += 1;
    }

    const patternCount = await pool.query(`SELECT COUNT(*)::int AS count FROM cookie_patterns`);

    console.log('\nPATTERN GENERATION');
    console.log('==================');
    console.log(`Source cookie names: ${cookieNames.length}`);
    console.log(`Generated patterns : ${generated.length}`);
    console.log(`Inserted           : ${inserted}`);
    console.log(`Updated            : ${updated}`);
    console.log(`Total patterns DB  : ${Number(patternCount.rows[0]?.count || 0)}`);
    console.log('==================\n');
}

run()
    .catch((error) => {
        console.error('Pattern generation failed:', error instanceof Error ? error.message : error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await pool.end();
    });
