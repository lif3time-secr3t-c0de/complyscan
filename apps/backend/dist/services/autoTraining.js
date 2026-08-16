"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AutoTrainingService = void 0;
const scan_repo_1 = require("../data/scan_repo");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
class AutoTrainingService {
    constructor() {
        this.trainingDataPath = path_1.default.join(process.cwd(), 'src', 'intelligence', 'training_data.json');
        this.scanRepo = new scan_repo_1.ScanRepository();
    }
    async learnFromScan(scanId) {
        try {
            const scan = await this.scanRepo.findById(scanId);
            if (!scan || !scan.findings)
                return;
            const findings = typeof scan.findings === 'string' ? JSON.parse(scan.findings) : scan.findings;
            if (!findings.report)
                return;
            const url = new URL(scan.target_url);
            const domain = url.hostname;
            // Extract patterns from this scan
            const patterns = [];
            const violations = [];
            findings.report.violations?.forEach((violation) => {
                violations.push(violation.type);
                // Extract cookie/tracker patterns
                if (violation.evidence) {
                    const matches = violation.evidence.match(/([a-zA-Z0-9_-]+\.(com|net|org|io|ai|co))/g);
                    if (matches) {
                        patterns.push(...matches);
                    }
                }
            });
            const trainingData = {
                domain,
                patterns: [...new Set(patterns)], // Remove duplicates
                riskScore: findings.report.riskScore || 0,
                violations: [...new Set(violations)],
                timestamp: new Date()
            };
            // Save training data
            await this.saveTrainingData(trainingData);
            // Update pattern database
            await this.updatePatternDatabase(trainingData);
            console.log(`🧠 Auto-trained from scan: ${domain}`);
        }
        catch (error) {
            console.error('Auto-training failed:', error);
        }
    }
    async saveTrainingData(data) {
        let existingData = [];
        try {
            if (fs_1.default.existsSync(this.trainingDataPath)) {
                const content = fs_1.default.readFileSync(this.trainingDataPath, 'utf-8');
                existingData = JSON.parse(content);
            }
        }
        catch (error) {
            console.error('Failed to read existing training data:', error);
        }
        // Add new data (limit to last 1000 entries to prevent bloat)
        existingData.push(data);
        if (existingData.length > 1000) {
            existingData = existingData.slice(-1000);
        }
        try {
            fs_1.default.writeFileSync(this.trainingDataPath, JSON.stringify(existingData, null, 2));
        }
        catch (error) {
            console.error('Failed to save training data:', error);
        }
    }
    async updatePatternDatabase(data) {
        // This would update the main pattern database
        // For now, we'll just log the learning
        console.log(`📚 Learned patterns for ${data.domain}:`, data.patterns);
        console.log(`🎯 Risk factors:`, data.violations);
    }
    async getInsightsForDomain(domain) {
        try {
            if (!fs_1.default.existsSync(this.trainingDataPath)) {
                return null;
            }
            const content = fs_1.default.readFileSync(this.trainingDataPath, 'utf-8');
            const trainingData = JSON.parse(content);
            // Find similar domains (same TLD, similar patterns)
            const domainParts = domain.split('.');
            const tld = domainParts[domainParts.length - 1];
            const similarDomains = trainingData.filter(d => {
                const parts = d.domain.split('.');
                return parts[parts.length - 1] === tld;
            });
            if (similarDomains.length === 0)
                return null;
            // Calculate average risk and common patterns
            const avgRisk = similarDomains.reduce((sum, d) => sum + d.riskScore, 0) / similarDomains.length;
            const allPatterns = similarDomains.flatMap(d => d.patterns);
            const commonPatterns = this.getMostCommon(allPatterns, 10);
            return {
                predictedRisk: Math.round(avgRisk),
                commonPatterns,
                sampleSize: similarDomains.length,
                confidence: Math.min(similarDomains.length / 10, 1) // More data = higher confidence
            };
        }
        catch (error) {
            console.error('Failed to get insights:', error);
            return null;
        }
    }
    getMostCommon(items, limit) {
        const counts = {};
        items.forEach(item => {
            counts[item] = (counts[item] || 0) + 1;
        });
        return Object.entries(counts)
            .sort(([, a], [, b]) => b - a)
            .slice(0, limit)
            .map(([item]) => item);
    }
}
exports.AutoTrainingService = AutoTrainingService;
