"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AIClient = void 0;
const axios_1 = __importDefault(require("axios"));
const db_1 = __importDefault(require("../db"));
class AIClient {
    constructor(pythonUrl = process.env.AI_SERVICE_URL || 'http://localhost:8000') {
        this.pythonUrl = pythonUrl;
    }
    async analyzeCookies(url, cookies) {
        const names = cookies.map(c => c.name);
        try {
            const resp = await axios_1.default.post(`${this.pythonUrl}/analyze`, { url, cookies: names }, { timeout: 30000 });
            // Store research results back into DB cookie_research_queue if present
            if (resp.data && resp.data.ai_analyses) {
                for (const item of resp.data.ai_analyses) {
                    try {
                        const cookieName = item.cookie;
                        const analysis = item.analysis || {};
                        const confidence = analysis.confidence || 0;
                        // Find any matching research queue entry
                        const domainPattern = this.extractDomainPattern(cookies.find(c => c.name === cookieName)?.domain || '');
                        const existing = await db_1.default.query(`SELECT id FROM cookie_research_queue WHERE cookie_name = $1 AND domain_pattern = $2`, [cookieName, domainPattern]);
                        if (existing.rows && existing.rows.length > 0) {
                            const id = existing.rows[0].id;
                            await db_1.default.query(`UPDATE cookie_research_queue SET research_notes = jsonb_set(coalesce(research_notes::jsonb, '{}'), '{llm}', $1), auto_confidence = $2, research_status = $3, updated_at = NOW() WHERE id = $4`, [JSON.stringify({ ai: analysis }), confidence, confidence >= 0.7 ? 'solved' : 'researching', id]);
                        }
                        else {
                            // Insert a lightweight research queue item so it shows up for manual review
                            await db_1.default.query(`INSERT INTO cookie_research_queue (cookie_name, domain_pattern, first_seen, last_seen, occurrences, research_status, auto_confidence, research_notes) VALUES ($1, $2, NOW(), NOW(), 1, $3, $4, $5)`, [cookieName, domainPattern, confidence >= 0.7 ? 'solved' : 'researching', confidence, JSON.stringify({ ai: analysis })]);
                        }
                    }
                    catch (err) {
                        // Don't fail entire process for a DB write error
                        console.error('Error storing AI research result', err);
                    }
                }
            }
            return resp.data.ai_analyses.map((a) => ({ cookie: a.cookie, analysis: a.analysis, processing_time: a.processing_time }));
        }
        catch (error) {
            console.error(`AI analyze error (${this.pythonUrl}):`, error?.message || error);
            return [];
        }
    }
    extractDomainPattern(domain) {
        if (!domain)
            return '';
        if (domain.startsWith('.'))
            return domain.substring(1);
        return domain;
    }
}
exports.AIClient = AIClient;
