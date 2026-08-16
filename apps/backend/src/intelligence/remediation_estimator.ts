/**
 * RemediationEstimator
 *
 * Provides regulatory context based on detected compliance patterns.
 *
 * IMPORTANT: A website scanner CANNOT reliably calculate actual fine amounts.
 * GDPR fines depend on: severity, intent, duration, cooperation, affected users,
 * previous violations, company size, and supervisory authority discretion.
 *
 * This module identifies which regulatory provisions MAY apply and provides
 * the statutory maximum penalty ranges for context — NOT predictions of
 * actual fines.
 */

import { ScanResult } from '../services/crawler_service';
import { Violation } from '../services/analyzer_service';

export interface RegulatoryExposure {
    regulation: string;
    article: string;
    description: string;
    statutoryMax: string;
    applicability: 'confirmed' | 'possible' | 'theoretical';
    basis: string;
}

export interface ComplianceFinding {
    category: string;
    finding: string;
    severity: 'critical' | 'high' | 'medium' | 'low';
    regulatoryContext: string;
    recommendedAction: string;
    note?: string;
}

export interface FinancialBlock {
    regulatoryExposures: RegulatoryExposure[];
    complianceFindings: ComplianceFinding[];
    summary: string;
    remediationNote: string;
    disclaimer: string;
}

export function estimateFinancialBlock(
    scanResult: ScanResult,
    violations: Violation[]
): FinancialBlock {
    const exposures: RegulatoryExposure[] = [];
    const findings: ComplianceFinding[] = [];

    // ── Third-party trackers ──────────────────────────────────────────
    const trackingScripts = scanResult.scripts.filter(s => s.tracker);
    if (trackingScripts.length > 0) {
        const trackerNames = trackingScripts.map(s => s.tracker?.name || s.url).slice(0, 5).join(', ');

        findings.push({
            category: 'Third-Party Tracking Scripts',
            finding: `${trackingScripts.length} third-party tracking scripts detected loading on this page. These scripts may set cookies, transmit data to external servers, or perform cross-site tracking.`,
            severity: 'medium',
            regulatoryContext: 'Under GDPR, processing personal data generally requires a lawful basis (Art. 6). The ePrivacy Directive requires consent before storing information on user devices. However, whether these specific scripts trigger those requirements depends on what data they collect, the applicable jurisdiction, and whether exemptions apply.',
            recommendedAction: 'Audit what data these scripts collect and where it is transmitted. Determine which legal framework applies to your user base. If consent is required, implement a Consent Management Platform (CMP) that blocks these scripts until consent is obtained.',
            note: `Detected: ${trackerNames}`
        });

        exposures.push({
            regulation: 'GDPR / ePrivacy',
            article: 'Art. 6(1)(a), Art. 7, ePrivacy Dir. Art. 5(3)',
            description: 'Potential consent requirement for data processing and device storage',
            statutoryMax: 'GDPR: Up to EUR 20M or 4% of global annual turnover. ePrivacy: penalties vary by member state.',
            applicability: 'possible',
            basis: `${trackingScripts.length} third-party scripts detected. Whether consent is required depends on what data is collected, jurisdiction, and applicable exemptions.`
        });
    }

    // ── High-risk tracking cookies ──────────────────────────────────────
    const highRiskCookies = scanResult.cookies.filter(c =>
        c.tracker?.category === 'Advertising' || c.tracker?.category === 'Marketing'
    );
    if (highRiskCookies.length > 0) {
        const names = highRiskCookies.map(c => c.name).slice(0, 5).join(', ');

        findings.push({
            category: 'Advertising/Marketing Cookies',
            finding: `${highRiskCookies.length} cookies matched known advertising or marketing cookie signatures. These cookie names are commonly associated with behavioral advertising and cross-site profiling.`,
            severity: 'medium',
            regulatoryContext: 'Advertising cookies that profile users across sites are generally subject to stricter requirements than functional cookies. However, the specific requirement depends on jurisdiction, whether data is combined with other data sources, and whether legitimate interest may apply.',
            recommendedAction: 'Verify whether these cookies are actually performing tracking or serving another purpose. Check if they are blocked by a CMP before consent. Review your cookie disclosure to ensure these are accurately categorized.',
            note: `Cookies: ${names}`
        });
    }

    // ── Unknown cookies ─────────────────────────────────────────────────
    const unknownCookies = scanResult.cookies.filter(c => !c.tracker);
    if (unknownCookies.length > 0) {
        findings.push({
            category: 'Unidentified Cookies',
            finding: `${unknownCookies.length} cookies could not be matched to our database. This does NOT necessarily indicate a violation.`,
            severity: 'low',
            regulatoryContext: 'A cookie being "unknown" to a scanner database means the scanner cannot identify it. It may be a first-party functional cookie, a session cookie, or a legitimate third-party cookie. Manual verification is needed.',
            recommendedAction: 'Review these cookies manually to determine their purpose and ensure appropriate disclosure in your privacy policy.',
            note: `Cookie names: ${unknownCookies.map(c => c.name).slice(0, 3).join(', ')}`
        });
    }

    // ── CCPA exposure ──────────────────────────────────────────────
    if (trackingScripts.length > 0) {
        exposures.push({
            regulation: 'CCPA (if applicable)',
            article: 'Civil Code §1798.150',
            description: 'Right to opt out of sale/sharing of personal information',
            statutoryMax: 'USD 100-750 per consumer per incident, or actual damages',
            applicability: 'theoretical',
            basis: 'Third-party advertising scripts may transmit data to external servers. Whether this constitutes a "sale" under CCPA depends on the business relationship, data flows, and whether the site serves California residents. This scanner does not verify CCPA applicability.'
        });
    }

    // ── ePrivacy Directive ──────────────────────────────────────────────
    if (trackingScripts.length > 0 || highRiskCookies.length > 0) {
        exposures.push({
            regulation: 'ePrivacy Directive (if applicable)',
            article: 'Directive 2002/58/EC Art. 5(3)',
            description: 'Consent requirement for storing information on user devices',
            statutoryMax: 'Penalties determined by member states (varies by jurisdiction)',
            applicability: 'possible',
            basis: 'Cookies and tracking scripts are stored on user devices. Whether consent is required depends on the applicable jurisdiction, whether the cookies are strictly necessary, and whether a valid consent mechanism is in place. This scanner does not assess CMP state.'
        });
    }

    const summary = findings.length > 0
        ? `Detected ${findings.length} finding(s) based on technical evidence. ${trackingScripts.length > 0 ? `${trackingScripts.length} third-party trackers identified.` : ''} ${highRiskCookies.length > 0 ? `${highRiskCookies.length} advertising cookies identified.` : ''} Each finding includes regulatory context, evidence, and recommended actions.`
        : 'No obvious compliance findings detected. A manual audit is still recommended.';

    return {
        regulatoryExposures: exposures,
        complianceFindings: findings,
        summary,
        remediationNote: 'This audit covers cookies, trackers, scripts, consent mechanisms, and privacy disclosures. Full compliance involves governance, policies, data processing agreements, data retention policies, and user rights mechanisms. Each finding should be reviewed with your legal/privacy team.',
        disclaimer: 'This is an automated technical analysis, not legal advice. Each finding is supported by technical evidence and mapped to relevant compliance requirements. Actual compliance depends on your jurisdiction, user base, data processing activities, and organizational measures. Consult a qualified privacy professional.'
    };
}
