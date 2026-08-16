"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ResearchEngine = void 0;
const db_1 = __importDefault(require("../db"));
const cookie_database_1 = require("./cookie_database");
class ResearchEngine {
    constructor() {
        this.knownPatterns = new Set();
        this.initializeKnownPatterns();
    }
    static getInstance() {
        if (!ResearchEngine.instance) {
            ResearchEngine.instance = new ResearchEngine();
        }
        return ResearchEngine.instance;
    }
    initializeKnownPatterns() {
        // Pre-load known cookie patterns from database
        Object.keys(cookie_database_1.cookieDatabase).forEach(cookieName => {
            this.knownPatterns.add(cookieName.toLowerCase());
        });
    }
    /**
     * Process unknown cookies from scan results
     */
    async processUnknownCookies(cookies, targetUrl) {
        const unknownCookies = cookies.filter(cookie => !this.knownPatterns.has(cookie.name.toLowerCase()));
        for (const cookie of unknownCookies) {
            await this.handleUnknownCookie(cookie.name, cookie.domain, targetUrl);
        }
    }
    /**
     * Handle individual unknown cookie
     */
    async handleUnknownCookie(cookieName, domain, targetUrl) {
        const domainPattern = this.extractDomainPattern(domain);
        // Check if cookie is already in research queue
        const existingItem = await this.findResearchItem(cookieName, domainPattern);
        if (existingItem) {
            // Update existing research item
            await this.updateResearchItem(existingItem.id, {
                occurrences: existingItem.occurrences + 1,
                last_seen: new Date(),
                research_notes: {
                    ...existingItem.research_notes,
                    last_seen_url: targetUrl
                }
            });
            // Auto-research if threshold reached
            if (existingItem.occurrences >= 5 && existingItem.research_status === 'pending') {
                await this.autoResearchCookie(existingItem);
            }
        }
        else {
            // Create new research item
            await this.createResearchItem({
                cookie_name: cookieName,
                domain_pattern: domainPattern,
                first_seen: new Date(),
                last_seen: new Date(),
                occurrences: 1,
                research_status: 'pending',
                auto_confidence: 0.0,
                research_notes: {
                    first_seen_url: targetUrl,
                    domains_seen: [domain]
                }
            });
        }
    }
    /**
     * Extract domain pattern for categorization
     */
    extractDomainPattern(domain) {
        if (domain.startsWith('.')) {
            return domain.substring(1); // Remove leading dot for subdomain cookies
        }
        return domain;
    }
    /**
     * Find research item by cookie name and domain pattern
     */
    async findResearchItem(cookieName, domainPattern) {
        const query = `
      SELECT * FROM cookie_research_queue 
      WHERE cookie_name = $1 AND domain_pattern = $2
    `;
        try {
            const result = await db_1.default.query(query, [cookieName, domainPattern]);
            return result.rows[0] || null;
        }
        catch (error) {
            console.error('Error finding research item:', error);
            return null;
        }
    }
    /**
     * Create new research item
     */
    async createResearchItem(item) {
        const query = `
      INSERT INTO cookie_research_queue (
        cookie_name, domain_pattern, first_seen, last_seen, 
        occurrences, research_status, auto_confidence, research_notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    `;
        try {
            await db_1.default.query(query, [
                item.cookie_name,
                item.domain_pattern,
                item.first_seen,
                item.last_seen,
                item.occurrences,
                item.research_status,
                item.auto_confidence,
                JSON.stringify(item.research_notes || {})
            ]);
        }
        catch (error) {
            console.error('Error creating research item:', error);
        }
    }
    /**
     * Update research item
     */
    async updateResearchItem(id, updates) {
        const fields = [];
        const values = [];
        let paramCount = 1;
        if (updates.occurrences !== undefined) {
            fields.push(`occurrences = $${paramCount++}`);
            values.push(updates.occurrences);
        }
        if (updates.last_seen !== undefined) {
            fields.push(`last_seen = $${paramCount++}`);
            values.push(updates.last_seen);
        }
        if (updates.research_notes !== undefined) {
            fields.push(`research_notes = $${paramCount++}`);
            values.push(JSON.stringify(updates.research_notes));
        }
        if (updates.research_status !== undefined) {
            fields.push(`research_status = $${paramCount++}`);
            values.push(updates.research_status);
        }
        if (updates.auto_confidence !== undefined) {
            fields.push(`auto_confidence = $${paramCount++}`);
            values.push(updates.auto_confidence);
        }
        fields.push(`updated_at = $${paramCount++}`);
        values.push(new Date());
        if (fields.length === 0)
            return;
        const query = `
      UPDATE cookie_research_queue 
      SET ${fields.join(', ')}
      WHERE id = $${paramCount}
    `;
        values.push(id);
        try {
            await db_1.default.query(query, values);
        }
        catch (error) {
            console.error('Error updating research item:', error);
        }
    }
    /**
     * Auto-research cookie using pattern matching and similarity analysis
     */
    async autoResearchCookie(item) {
        await this.updateResearchItem(item.id, { research_status: 'researching' });
        try {
            // Pattern-based analysis
            const analysis = this.analyzeCookiePattern(item.cookie_name);
            // Similarity matching with known cookies
            const similarCookies = this.findSimilarCookies(item.cookie_name);
            // Domain context analysis
            const domainContext = this.analyzeDomainContext(item.domain_pattern);
            // Calculate confidence score
            const confidence = this.calculateConfidence(analysis, similarCookies, domainContext);
            if (confidence >= 0.7) {
                // High confidence - auto-approve
                await this.updateResearchItem(item.id, {
                    research_status: 'solved',
                    suggested_purpose: analysis.suggestedPurpose,
                    suggested_category: analysis.suggestedCategory,
                    auto_confidence: confidence,
                    research_notes: {
                        ...item.research_notes,
                        auto_research: {
                            analysis,
                            similar_cookies: similarCookies,
                            domain_context: domainContext,
                            confidence
                        }
                    }
                });
                // Add to main cookie database
                await this.addToCookieDatabase(item.cookie_name, analysis.suggestedPurpose, analysis.suggestedCategory, confidence);
            }
            else {
                // Medium confidence - keep for manual review
                await this.updateResearchItem(item.id, {
                    suggested_purpose: analysis.suggestedPurpose,
                    suggested_category: analysis.suggestedCategory,
                    auto_confidence: confidence,
                    research_notes: {
                        ...item.research_notes,
                        auto_research: {
                            analysis,
                            similar_cookies: similarCookies,
                            domain_context: domainContext,
                            confidence
                        }
                    }
                });
            }
        }
        catch (error) {
            console.error('Error in auto-research:', error);
            await this.updateResearchItem(item.id, { research_status: 'pending' });
        }
    }
    /**
     * Analyze cookie name patterns
     */
    analyzeCookiePattern(cookieName) {
        const lowerName = cookieName.toLowerCase();
        // Pattern matching logic
        if (lowerName.includes('_ga') || lowerName.includes('google')) {
            return { suggestedPurpose: 'Google Analytics tracking', suggestedCategory: 'analytics' };
        }
        if (lowerName.includes('_fb') || lowerName.includes('facebook')) {
            return { suggestedPurpose: 'Facebook tracking and conversion', suggestedCategory: 'advertising' };
        }
        if (lowerName.includes('session') || lowerName.includes('auth')) {
            return { suggestedPurpose: 'User authentication and session management', suggestedCategory: 'functional' };
        }
        if (lowerName.includes('consent') || lowerName.includes('cookie')) {
            return { suggestedPurpose: 'Cookie consent preferences', suggestedCategory: 'functional' };
        }
        if (lowerName.includes('ad') || lowerName.includes('track')) {
            return { suggestedPurpose: 'Advertising and user tracking', suggestedCategory: 'advertising' };
        }
        // Default fallback
        return { suggestedPurpose: 'Unknown functionality - requires manual review', suggestedCategory: 'unknown' };
    }
    /**
     * Find similar cookies in known database
     */
    findSimilarCookies(cookieName) {
        const results = [];
        const lowerName = cookieName.toLowerCase();
        for (const knownCookie of Object.keys(cookie_database_1.cookieDatabase)) {
            const similarity = this.calculateSimilarity(lowerName, knownCookie.toLowerCase());
            if (similarity > 0.6) {
                results.push({ name: knownCookie, similarity });
            }
        }
        return results.sort((a, b) => b.similarity - a.similarity).slice(0, 5);
    }
    /**
     * Calculate string similarity (Levenshtein distance normalized)
     */
    calculateSimilarity(s1, s2) {
        const longer = s1.length > s2.length ? s1 : s2;
        const shorter = s1.length > s2.length ? s2 : s1;
        if (longer.length === 0)
            return 1.0;
        return (longer.length - this.levenshteinDistance(longer, shorter)) / longer.length;
    }
    levenshteinDistance(s1, s2) {
        const track = Array(s2.length + 1).fill(null).map(() => Array(s1.length + 1).fill(null));
        for (let i = 0; i <= s1.length; i += 1) {
            track[0][i] = i;
        }
        for (let j = 0; j <= s2.length; j += 1) {
            track[j][0] = j;
        }
        for (let j = 1; j <= s2.length; j += 1) {
            for (let i = 1; i <= s1.length; i += 1) {
                const indicator = s1[i - 1] === s2[j - 1] ? 0 : 1;
                track[j][i] = Math.min(track[j][i - 1] + 1, // deletion
                track[j - 1][i] + 1, // insertion
                track[j - 1][i - 1] + indicator // substitution
                );
            }
        }
        return track[s2.length][s1.length];
    }
    /**
     * Analyze domain context for better categorization
     */
    analyzeDomainContext(domainPattern) {
        // Simple domain-based categorization
        if (domainPattern.includes('google')) {
            return { category: 'analytics', context: 'Google services' };
        }
        if (domainPattern.includes('facebook') || domainPattern.includes('fb')) {
            return { category: 'advertising', context: 'Facebook platform' };
        }
        if (domainPattern.includes('doubleclick') || domainPattern.includes('ad')) {
            return { category: 'advertising', context: 'Advertising network' };
        }
        return { category: 'unknown', context: 'General website' };
    }
    /**
     * Calculate overall confidence score
     */
    calculateConfidence(analysis, similarCookies, domainContext) {
        let confidence = 0.0;
        // Pattern analysis confidence
        if (analysis.suggestedCategory !== 'unknown') {
            confidence += 0.3;
        }
        // Similar cookies confidence (weighted by similarity)
        if (similarCookies.length > 0) {
            const maxSimilarity = Math.max(...similarCookies.map(c => c.similarity));
            confidence += maxSimilarity * 0.4;
        }
        // Domain context confidence
        if (domainContext.category !== 'unknown') {
            confidence += 0.2;
        }
        // Occurrence count bonus (more occurrences = higher confidence)
        // This is applied externally based on the research item
        return Math.min(confidence, 1.0);
    }
    /**
     * Add researched cookie to main database
     */
    async addToCookieDatabase(cookieName, purpose, category, confidence) {
        // Add to in-memory database - only include properties that exist in the interface
        const validCategory = ['necessary', 'analytics', 'advertising', 'security', 'functional', 'unknown'].includes(category)
            ? category
            : 'unknown';
        cookie_database_1.cookieDatabase[cookieName] = {
            purpose,
            category: validCategory,
            common_on: 'Unknown'
        };
        // Also add to known patterns for future reference
        this.knownPatterns.add(cookieName.toLowerCase());
        console.log(`✅ Auto-added cookie to database: ${cookieName} (${validCategory})`);
    }
    /**
     * Get research queue stats for dashboard
     */
    async getResearchStats() {
        const query = `
      SELECT 
        research_status,
        COUNT(*) as count
      FROM cookie_research_queue
      GROUP BY research_status
    `;
        try {
            const result = await db_1.default.query(query);
            const stats = {
                total: 0,
                pending: 0,
                researching: 0,
                solved: 0,
                rejected: 0
            };
            result.rows.forEach(row => {
                stats.total += parseInt(row.count);
                stats[row.research_status] = parseInt(row.count);
            });
            return stats;
        }
        catch (error) {
            console.error('Error getting research stats:', error);
            return { total: 0, pending: 0, researching: 0, solved: 0, rejected: 0 };
        }
    }
    /**
     * Get recent research items
     */
    async getRecentResearchItems(limit = 10) {
        const query = `
      SELECT * FROM cookie_research_queue
      ORDER BY last_seen DESC
      LIMIT $1
    `;
        try {
            const result = await db_1.default.query(query, [limit]);
            return result.rows;
        }
        catch (error) {
            console.error('Error getting recent research items:', error);
            return [];
        }
    }
    /**
     * Cleanup old research items (older than 30 days)
     */
    async cleanupOldResearch() {
        const query = `
      DELETE FROM research_queue
      WHERE updated_at < NOW() - INTERVAL '30 days'
        AND research_status IN ('rejected', 'solved')
    `;
        try {
            await db_1.default.query(query);
            console.log('✅ Old research items cleaned up');
        }
        catch (error) {
            console.error('Error cleaning up old research:', error);
        }
    }
}
exports.ResearchEngine = ResearchEngine;
