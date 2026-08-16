export interface CompanyData {
    annualRevenue?: number;
    location?: string;
    californiaTraffic?: number;
    estimatedUsers?: number;
}

export interface ExposureBreakdown {
    gdprExposure: number;
    ccpaExposure: number;
    industrySpecificExposure: number;
    totalExposure: number;
    explanation: string;
}

export class RealExposureCalculator {
    // DEPRECATED: Use FinancialExposureCalculator from real_financial_calculator.ts instead
    // This class is kept for backward compatibility but all real calculations should use the new module
    
    calculateExposure(violations: any[], companyData: CompanyData, businessType: string): ExposureBreakdown {
        // For backward compatibility, delegate to new calculator
        const FinancialExposureCalculator = require('./real_financial_calculator').FinancialExposureCalculator;
        const result = FinancialExposureCalculator.calculateCombined({
            annualRevenue: companyData.annualRevenue || 50000000,
            californiaUsers: companyData.californiaTraffic || (companyData.estimatedUsers || 100000) * 0.12,
            violationType: 'severe',
            companySize: 'medium',
            dataExposed: true,
            cooperationLevel: 'partial'
        });
        
        return {
            gdprExposure: result.gdprEstimate.estimatedFineMin,
            ccpaExposure: result.ccpaEstimate.estimatedFineMin,
            industrySpecificExposure: 0,
            totalExposure: result.estimatedFineMin,
            explanation: `GDPR (Article 83-84): $${result.gdprEstimate.estimatedFineMin.toLocaleString()}-$${result.gdprEstimate.estimatedFineMax.toLocaleString()} | CCPA (§1798.150): $${result.ccpaEstimate.estimatedFineMin.toLocaleString()}-$${result.ccpaEstimate.estimatedFineMax.toLocaleString()}`
        };
    }

    private calculateGdprExposure(violations: any[], companyData: CompanyData, businessType: string): number {
        // DEPRECATED: Use real_financial_calculator.ts instead
        return 0;
    }

    private calculateCcpaExposure(violations: any[], companyData: CompanyData): number {
        // DEPRECATED: Use real_financial_calculator.ts instead
        return 0;
    }

    private calculateIndustrySpecificExposure(violations: any[], companyData: CompanyData, businessType: string): number {
        switch (businessType) {
            case 'ai_chat':
                // AI platforms face additional EU AI Act penalties
                return 500000; // Base €500K for AI-specific violations

            case 'healthcare':
                // HIPAA: $100 - $50,000 per violation, up to $1.5M per year
                const hipaaViolations = violations.filter(v => v.type === 'health_data').length;
                return hipaaViolations * 25000; // Average $25K per violation

            case 'finance':
                // SEC/FINRA violations
                return 250000; // Base penalty for recordkeeping failures

            default:
                return 0;
        }
    }

    private estimateRevenue(businessType: string): number {
        // Proprietary revenue estimation based on business type
        const revenueEstimates: Record<string, number> = {
            'tech_giant_regulatory_target': 280000000000, // $280B for Google/Meta
            'ai_chat': 50000000, // $50M for AI platforms
            'ecommerce': 10000000, // $10M for e-commerce
            'healthcare': 5000000, // $5M for healthcare
            'finance': 20000000, // $20M for fintech
            'generic': 2000000 // $2M default
        };

        return revenueEstimates[businessType] || revenueEstimates['generic'];
    }

    private calculateRiskMultiplier(violations: any[], businessType: string): number {
        // Base multiplier on violation count and severity
        let multiplier = 0.1; // 10% of max fine for minor issues

        const severityWeights: Record<string, number> = {
            'critical': 0.8,  // 80% of max fine
            'high': 0.5,      // 50% of max fine
            'medium': 0.2,    // 20% of max fine
            'low': 0.05       // 5% of max fine
        };

        for (const violation of violations) {
            const weight = severityWeights[violation.severity] || 0.1;
            multiplier = Math.max(multiplier, weight);
        }

        // Industry-specific multipliers
        if (businessType === 'ai_chat') {
            multiplier *= 1.5; // AI companies under heavier scrutiny
        } else if (businessType === 'healthcare') {
            multiplier *= 1.3; // Healthcare also high-risk
        }

        return Math.min(multiplier, 0.9); // Cap at 90% of theoretical max
    }

    private calculateEnforcementProbability(location: string): number {
        // Enforcement probability by jurisdiction
        const probabilities: Record<string, number> = {
            'EU': 0.75,      // 75% - Very active enforcement
            'US-CA': 0.60,   // 60% - California AG active
            'US-NY': 0.50,   // 50% - NY also active
            'US': 0.30,      // 30% - Federal enforcement lower
            'UK': 0.70,      // 70% - ICO very active
            'default': 0.25  // 25% - Other jurisdictions
        };

        return probabilities[location] || probabilities['default'];
    }

    private checkIntentionalViolation(violations: any[]): boolean {
        // Check if violations appear intentional (no consent mechanisms, dark patterns, etc.)
        return violations.some(v =>
            v.type === 'no_consent_mechanism' ||
            v.type === 'dark_pattern' ||
            v.description?.includes('intentional')
        );
    }

    private generateExplanation(gdpr: number, ccpa: number, industry: number, businessType: string): string {
        const parts = [];

        if (gdpr > 0) {
            parts.push(`GDPR Exposure: $${gdpr.toLocaleString()} (up to 4% of revenue or €20M)`);
        }

        if (ccpa > 0) {
            parts.push(`CCPA Exposure: $${ccpa.toLocaleString()} ($2,500-$7,500 per violation)`);
        }

        if (industry > 0) {
            const industryNames: Record<string, string> = {
                'ai_chat': 'EU AI Act',
                'healthcare': 'HIPAA',
                'finance': 'SEC/FINRA'
            };
            parts.push(`${industryNames[businessType] || 'Industry'} Penalties: $${industry.toLocaleString()}`);
        }

        return parts.join('. ') || 'No significant exposure detected.';
    }
}
