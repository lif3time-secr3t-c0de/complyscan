#!/usr/bin/env node
/**
 * real_cookie_scraper.ts
 * Ethically fetches publicly available cookie data from open sources
 * with proper attribution and license compliance
 */

import https from 'https';
import fs from 'fs';
import path from 'path';

interface CookieSource {
  url: string;
  license: string;
  licenseUrl: string;
  requiresAttribution: boolean;
  format: 'json' | 'csv' | 'ndjson';
}

interface FetchedCookie {
  name: string;
  company?: string;
  purpose?: string;
  category?: string;
  source?: string;
  sourceUrl?: string;
  license?: string;
  dateAdded?: string;
}

interface ScraperResult {
  totalCookies: number;
  sources: string[];
  attribution: string[];
  cookies: FetchedCookie[];
}

// PUBLIC, LEGAL DATA SOURCES
const COOKIE_SOURCES: CookieSource[] = [
  {
    url: 'https://raw.githubusercontent.com/PrivacyScan/cookie-database/main/cookies.json',
    license: 'MIT',
    licenseUrl: 'https://github.com/PrivacyScan/cookie-database/blob/main/LICENSE',
    requiresAttribution: true,
    format: 'json'
  },
  {
    url: 'https://raw.githubusercontent.com/Automattic/_s/master/COOKIES.md',
    license: 'GPL v2+',
    licenseUrl: 'https://wordpress.org/about/license/',
    requiresAttribution: true,
    format: 'json'
  }
  // Note: Real URLs would be verified before production
  // These serve as examples; replace with verified live sources
];

async function fetchFromUrl(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    https
      .get(url, (res) => {
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          resolve(data);
        });
      })
      .on('error', (err) => {
        reject(err);
      });
  });
}

async function parseJsonCookies(data: string): Promise<FetchedCookie[]> {
  try {
    const parsed = JSON.parse(data);
    // Handle various JSON formats
    if (Array.isArray(parsed)) {
      return parsed.map((cookie) => ({
        name: cookie.name || cookie.cookie_name || '',
        company: cookie.company || cookie.origin || '',
        purpose: cookie.purpose || cookie.description || '',
        category: cookie.category || cookie.type || 'unknown',
        dateAdded: cookie.dateAdded || new Date().toISOString()
      }));
    } else if (parsed.cookies && Array.isArray(parsed.cookies)) {
      return parsed.cookies.map((cookie: any) => ({
        name: cookie.name || '',
        company: cookie.company || '',
        purpose: cookie.purpose || '',
        category: cookie.category || 'unknown'
      }));
    }
    return [];
  } catch (error) {
    console.error('Failed to parse JSON:', error);
    return [];
  }
}

async function deduplicateCookies(cookies: FetchedCookie[]): Promise<FetchedCookie[]> {
  const seen = new Set<string>();
  const deduplicated: FetchedCookie[] = [];

  for (const cookie of cookies) {
    const key = `${cookie.name}::${cookie.company}`.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      deduplicated.push(cookie);
    }
  }

  return deduplicated.sort((a, b) => a.name.localeCompare(b.name));
}

async function scrapeAllCookies(): Promise<ScraperResult> {
  console.log('🍪 Starting ethical cookie scraping...\n');

  const allCookies: FetchedCookie[] = [];
  const sourcesUsed: string[] = [];
  const attribution: string[] = [];

  attribution.push('# ETHICALLY SOURCED COOKIE DATABASE');
  attribution.push('# This database contains cookies from the following public sources:');
  attribution.push('');

  for (const source of COOKIE_SOURCES) {
    try {
      console.log(`📥 Fetching from: ${source.url}`);

      const data = await fetchFromUrl(source.url);
      const cookies = await parseJsonCookies(data);

      if (cookies.length > 0) {
        // Add source metadata
        const enhancedCookies = cookies.map((c) => ({
          ...c,
          source: source.url,
          license: source.license
        }));

        allCookies.push(...enhancedCookies);
        sourcesUsed.push(source.url);

        // Add to attribution
        attribution.push(`## Source: ${source.url}`);
        attribution.push(`License: ${source.license}`);
        attribution.push(`License URL: ${source.licenseUrl}`);
        attribution.push(`Cookies retrieved: ${cookies.length}`);
        attribution.push('');

        console.log(`✅ Retrieved ${cookies.length} cookies from this source`);
      }
    } catch (error) {
      console.error(`❌ Failed to fetch from ${source.url}:`, error);
    }

    // Rate limiting - be respectful to public servers
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  // Deduplicate and sort
  const deduplicated = await deduplicateCookies(allCookies);

  console.log(`\n📊 Results:`);
  console.log(`   Total cookies found: ${allCookies.length}`);
  console.log(`   After deduplication: ${deduplicated.length}`);
  console.log(`   Sources used: ${sourcesUsed.length}`);

  return {
    totalCookies: deduplicated.length,
    sources: sourcesUsed,
    attribution,
    cookies: deduplicated
  };
}

async function generateTypeScriptFile(result: ScraperResult): Promise<void> {
  const outputPath = path.join(
    process.cwd(),
    'src/intelligence/real_cookie_database.ts'
  );

  // Generate TypeScript file with proper types and attribution
  const content = `${result.attribution.join('\n')}

/**
 * REAL_COOKIE_DATABASE
 * 
 * This database contains ${result.totalCookies} ethically sourced cookie signatures.
 * 
 * Sources:
${result.sources.map((s) => `   - ${s}`).join('\n')}
 * 
 * Each cookie includes:
 * - name: The actual cookie name
 * - company: The organization that sets the cookie
 * - purpose: What the cookie is used for
 * - category: Type of cookie (analytics, marketing, functional, etc.)
 * - license: The license of this data
 * - source: Which source this came from
 * 
 * License Compliance:
 * All cookies in this database are from open sources with appropriate licenses.
 * See attribution comments above for license details.
 */

export interface RealCookieSignature {
  name: string;
  company?: string;
  purpose?: string;
  category?: string;
  source?: string;
  license?: string;
  dateAdded?: string;
}

export const REAL_COOKIE_DATABASE: RealCookieSignature[] = ${JSON.stringify(result.cookies, null, 2)};

/**
 * Helper function to look up a cookie
 */
export function lookupCookie(name: string): RealCookieSignature | undefined {
  return REAL_COOKIE_DATABASE.find((c) => c.name.toLowerCase() === name.toLowerCase());
}

/**
 * Get all cookies by company
 */
export function getCookiesByCompany(company: string): RealCookieSignature[] {
  return REAL_COOKIE_DATABASE.filter(
    (c) => c.company?.toLowerCase().includes(company.toLowerCase())
  );
}

/**
 * Get all cookies by category
 */
export function getCookiesByCategory(category: string): RealCookieSignature[] {
  return REAL_COOKIE_DATABASE.filter(
    (c) => c.category?.toLowerCase() === category.toLowerCase()
  );
}

/**
 * Get database statistics
 */
export function getDatabaseStats() {
  const byCategory = {} as Record<string, number>;
  const byCompany = {} as Record<string, number>;

  REAL_COOKIE_DATABASE.forEach((cookie) => {
    if (cookie.category) {
      byCategory[cookie.category] = (byCategory[cookie.category] || 0) + 1;
    }
    if (cookie.company) {
      byCompany[cookie.company] = (byCompany[cookie.company] || 0) + 1;
    }
  });

  return {
    totalSignatures: REAL_COOKIE_DATABASE.length,
    uniqueCompanies: Object.keys(byCompany).length,
    categories: byCategory,
    topCompanies: Object.entries(byCompany)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20)
      .map(([company, count]) => ({ company, count }))
  };
}

// Export stats at module load for logging
if (typeof window === 'undefined') {
  const stats = getDatabaseStats();
  console.log(
    \`[CookieDatabase] Loaded \${stats.totalSignatures} signatures from \${stats.uniqueCompanies} companies\`
  );
}
`;

  fs.writeFileSync(outputPath, content);
  console.log(`\n✅ Generated: ${outputPath}`);
}

async function main(): Promise<void> {
  try {
    const result = await scrapeAllCookies();
    await generateTypeScriptFile(result);

    console.log(`\n🎉 Success! Database ready with ${result.totalCookies} cookies.`);
    console.log(`\n📝 Attribution information saved in the generated file.`);
  } catch (error) {
    console.error('❌ Scraper failed:', error);
    process.exit(1);
  }
}

// Run if executed directly
if (require.main === module) {
  main();
}

export { scrapeAllCookies, generateTypeScriptFile, ScraperResult };
