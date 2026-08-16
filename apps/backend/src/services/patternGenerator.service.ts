export interface GeneratedPattern {
    pattern: string;
    company: string;
    examples: string[];
    confidence: number;
    source: 'prefix' | 'suffix';
}

function escapeRegex(input: string): string {
    return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export class PatternGenerator {
    // Generate patterns from known cookies
    generatePatterns(knownCookies: string[]): GeneratedPattern[] {
        const patterns: GeneratedPattern[] = [];
        const cleaned = Array.from(
            new Set(
                knownCookies
                    .map((cookie) => (cookie || '').trim())
                    .filter(Boolean)
            )
        );

        // Group cookies by common prefixes
        const prefixGroups = this.groupByPrefix(cleaned);

        for (const [prefix, cookies] of Object.entries(prefixGroups)) {
            if (cookies.length > 3) {
                patterns.push({
                    pattern: `^${escapeRegex(prefix)}.*`,
                    company: this.guessCompany(prefix),
                    examples: cookies.slice(0, 5),
                    confidence: 80,
                    source: 'prefix'
                });
            }
        }

        // Group by common suffixes
        const suffixGroups = this.groupBySuffix(cleaned);

        for (const [suffix, cookies] of Object.entries(suffixGroups)) {
            if (cookies.length > 3) {
                patterns.push({
                    pattern: `.*${escapeRegex(suffix)}$`,
                    company: this.guessCompany(suffix),
                    examples: cookies.slice(0, 5),
                    confidence: 70,
                    source: 'suffix'
                });
            }
        }

        return patterns.sort((a, b) => b.confidence - a.confidence || b.examples.length - a.examples.length);
    }

    private groupByPrefix(cookies: string[]): Record<string, string[]> {
        const groups: Record<string, string[]> = Object.create(null);

        cookies.forEach((cookie) => {
            // Get prefix (first 3-5 chars)
            const prefix = cookie.substring(0, 4);
            if (!prefix) return;
            if (!groups[prefix]) groups[prefix] = [];
            groups[prefix].push(cookie);
        });

        return groups;
    }

    private groupBySuffix(cookies: string[]): Record<string, string[]> {
        const groups: Record<string, string[]> = Object.create(null);

        cookies.forEach((cookie) => {
            // Get suffix (last 3-5 chars)
            const suffix = cookie.slice(-4);
            if (!suffix) return;
            if (!groups[suffix]) groups[suffix] = [];
            groups[suffix].push(cookie);
        });

        return groups;
    }

    private guessCompany(prefix: string): string {
        // Map common prefixes to companies
        const companyMap: Record<string, string> = {
            _ga: 'Google',
            _fb: 'Facebook',
            _li: 'LinkedIn',
            _tw: 'Twitter',
            _hj: 'Hotjar',
            _cl: 'Cloudflare',
            _sp: 'Spotify',
            _am: 'Amazon',
            _ms: 'Microsoft',
            _ap: 'Apple'
        };

        if (companyMap[prefix]) return companyMap[prefix];

        // Handle cases like "_ga_" / "_gid" / "ga_" where exact 4-char key differs
        for (const [key, company] of Object.entries(companyMap)) {
            if (prefix.startsWith(key) || key.startsWith(prefix)) {
                return company;
            }
        }

        return 'Unknown';
    }
}
