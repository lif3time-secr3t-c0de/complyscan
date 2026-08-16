export interface BusinessContext {
    baseRisk: 'LOW' | 'MEDIUM' | 'HIGH' | 'VERY_HIGH';
    dataSensitivity: 'LOW' | 'MEDIUM' | 'HIGH' | 'VERY_HIGH';
    regulatoryFocus: 'LOW' | 'MODERATE' | 'STRICT' | 'CRITICAL';
    enforcementTrend: string;
    industryType: string;
    specificRequirements: string[];
}

export class BusinessContextAnalyzer {
    private industryRules: Map<string, any>;

    constructor() {
        this.industryRules = new Map();
        this.buildIndustryRules();
    }

    private parseHostname(websiteUrl: string): string | null {
        try {
            const parsed = new URL(websiteUrl.startsWith('http') ? websiteUrl : `https://${websiteUrl}`);
            return parsed.hostname.toLowerCase();
        } catch {
            return null;
        }
    }

    private buildIndustryRules() {
        this.industryRules.set('ai_chat', {
            riskLevel: 'VERY_HIGH',
            dataSensitivity: 'VERY_HIGH',
            regulatoryFocus: 'CRITICAL',
            specificRequirements: [
                'Explicit consent for conversation data processing',
                'Right to explanation for AI decisions',
                'Data retention limits for user conversations',
                    'Transparency about data analysis methods'
            ],
            recentFines: [
                'ChatGPT - €20M potential (under investigation by Italian DPA)',
                'AI startup - €5M for insufficient training data consent'
            ],
            enforcementTrend: 'AI companies under microscope in 2024-2026. EU AI Act enforcement begins.'
        });

        this.industryRules.set('ecommerce', {
            riskLevel: 'MEDIUM',
            dataSensitivity: 'MEDIUM',
            regulatoryFocus: 'MODERATE',
            specificRequirements: [
                'Shopping cart abandonment email consent',
                'Payment data PCI-DSS compliance',
                'Shipping data minimization',
                'Marketing cookie consent'
            ],
            recentFines: [
                'Amazon - €746M for cookie violations',
                'H&M - €35M for employee surveillance'
            ],
            enforcementTrend: 'Retail targeted during Q4 (holiday season) for dark patterns and consent violations'
        });

        this.industryRules.set('healthcare', {
            riskLevel: 'VERY_HIGH',
            dataSensitivity: 'VERY_HIGH',
            regulatoryFocus: 'CRITICAL',
            specificRequirements: [
                'HIPAA Security Rule compliance',
                'Patient portal security (15-min timeout)',
                'Telehealth E2E encryption',
                'PHI data breach notification'
            ],
            recentFines: [
                'Telehealth provider - $85K for JS-only timeout',
                'Hospital - $4.3M for unencrypted PHI'
            ],
            enforcementTrend: 'OCR targets small practices Q4 for quick settlements'
        });

        this.industryRules.set('finance', {
            riskLevel: 'HIGH',
            dataSensitivity: 'HIGH',
            regulatoryFocus: 'STRICT',
            specificRequirements: [
                'SEC 17a-4 communication archival (7 years)',
                'GLBA Safeguards Rule compliance',
                'FINRA recordkeeping requirements'
            ],
            recentFines: [
                'Major bank - $200M for WhatsApp usage violations',
                'Fintech - $15M for inadequate data protection'
            ],
            enforcementTrend: 'Fintech apps increasingly targeted. SEC focuses on communication archival.'
        });
    }

    analyzeRisk(websiteUrl: string, industry?: string): BusinessContext {
        const hostname = this.parseHostname(websiteUrl) || websiteUrl.toLowerCase();

        // SPECIAL CASE: Google (Regulatory Target #1)
        if (this.isGoogleProperty(hostname)) {
            return {
                baseRisk: 'VERY_HIGH',
                dataSensitivity: 'VERY_HIGH',
                regulatoryFocus: 'CRITICAL',
                enforcementTrend: 'Tech giants face unprecedented global scrutiny. Google: €8B+ in EU antitrust fines, DOJ lawsuit, UK £15B class action. Gatekeeper status under Digital Markets Act.',
                industryType: 'tech_giant_regulatory_target',
                specificRequirements: [
                    'EU Digital Markets Act "Gatekeeper" obligations',
                    'Cross-service data sharing explicit consent',
                    'Default opt-OUT for personalized advertising',
                    'No dark patterns in consent flows',
                    'Antitrust data portability requirements',
                    'Special GDPR "dominant position" penalties (up to 6% revenue vs standard 4%)'
                ]
            };
        }

        // Detect industry from URL if not provided
        const detectedIndustry = industry || this.detectIndustry(hostname);
        const rules = this.industryRules.get(detectedIndustry);

        if (rules) {
            return {
                baseRisk: rules.riskLevel,
                dataSensitivity: rules.dataSensitivity,
                regulatoryFocus: rules.regulatoryFocus,
                enforcementTrend: rules.enforcementTrend,
                industryType: detectedIndustry,
                specificRequirements: rules.specificRequirements
            };
        }

        // Default generic context
        return {
            baseRisk: 'MEDIUM',
            dataSensitivity: 'MEDIUM',
            regulatoryFocus: 'MODERATE',
            enforcementTrend: 'Standard enforcement patterns apply',
            industryType: 'generic',
            specificRequirements: ['GDPR Article 6 lawful basis', 'CCPA Do Not Sell compliance']
        };
    }

    private isGoogleProperty(hostname: string): boolean {
        return hostname.endsWith('google.com') ||
            hostname.endsWith('youtube.com') ||
            hostname.endsWith('gmail.com') ||
            hostname.includes('gstatic.com') ||
            hostname.includes('googleapis.com');
    }

    private detectIndustry(urlOrHost: string): string {
        const urlLower = urlOrHost.toLowerCase();

        const knownDomains: Record<string, string> = {
            'google.com': 'tech_giant_regulatory_target',
            'youtube.com': 'tech_giant_regulatory_target',
            'openai.com': 'ai_chat',
            'deepseek.com': 'ai_chat',
            'anthropic.com': 'ai_chat',
            'healthcare.gov': 'healthcare',
            'mayoclinic.org': 'healthcare',
            'bankofamerica.com': 'finance',
            'chase.com': 'finance',
            'stripe.com': 'finance',
            'amazon.com': 'ecommerce',
            'shopify.com': 'ecommerce',
            'ebay.com': 'ecommerce'
        };

        const domainMatch = Object.entries(knownDomains).find(([domain]) => urlLower.endsWith(domain));
        if (domainMatch) {
            return domainMatch[1];
        }

        if (urlLower.endsWith('.health') || urlLower.includes('.clinic') || urlLower.includes('.hospital')) {
            return 'healthcare';
        }
        if (urlLower.endsWith('.bank') || urlLower.includes('finance') || urlLower.includes('fintech')) {
            return 'finance';
        }

        // AI Platform detection
        const aiKeywords = ['ai', 'chat', 'gpt', 'claude', 'llama', 'deepseek', 'copilot', 'assistant'];
        if (aiKeywords.some(keyword => urlLower.includes(keyword))) {
            return 'ai_chat';
        }

        // E-commerce detection
        const ecommerceKeywords = ['shop', 'store', 'cart', 'checkout', 'buy', 'ecommerce', 'marketplace'];
        if (ecommerceKeywords.some(keyword => urlLower.includes(keyword))) {
            return 'ecommerce';
        }

        // Healthcare detection
        const healthcareKeywords = ['health', 'medical', 'patient', 'clinic', 'hospital', 'telehealth', 'pharmacy'];
        if (healthcareKeywords.some(keyword => urlLower.includes(keyword))) {
            return 'healthcare';
        }

        // Finance detection
        const financeKeywords = ['bank', 'invest', 'trading', 'finance', 'fintech', 'crypto', 'wallet'];
        if (financeKeywords.some(keyword => urlLower.includes(keyword))) {
            return 'finance';
        }

        return 'generic';
    }

    isAIPlatform(url: string): boolean {
        return this.detectIndustry(url) === 'ai_chat';
    }

    isEcommerce(url: string): boolean {
        return this.detectIndustry(url) === 'ecommerce';
    }
}
