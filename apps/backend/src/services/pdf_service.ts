import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import { FinancialBlock } from '../intelligence/remediation_estimator';

export interface ReportData {
    url: string;
    scanDate: string;
    riskLevel: string;
    summary: string;
    violationsCount: number;
    violations: Array<{ type: string; severity: string; description: string; evidence?: string; regulation?: string }>;
    topCookies: Array<{ name: string; purpose: string; risk: string }>;
    cookieIntelligence?: any;
    financialBlock?: FinancialBlock;
    pagesScanned?: string[];
}

const COLORS = {
    primary: '#f97316',
    dark: '#0f172a',
    cardBg: '#f8fafc',
    border: '#e2e8f0',
    text: '#1e293b',
    textMuted: '#64748b',
    textLight: '#94a3b8',
    red: '#dc2626',
    redBg: '#fef2f2',
    redBorder: '#fca5a5',
    green: '#16a34a',
    greenBg: '#f0fdf4',
    greenBorder: '#86efac',
    amber: '#d97706',
    amberBg: '#fffbeb',
    amberBorder: '#fcd34d',
    blue: '#2563eb',
    blueBg: '#eff6ff',
    blueBorder: '#93c5fd',
    white: '#ffffff',
    lightGray: '#f1f5f9',
};

export class PdfService {
    private reportsDir: string;

    constructor() {
        this.reportsDir = path.join(process.cwd(), 'reports');
        if (!fs.existsSync(this.reportsDir)) {
            fs.mkdirSync(this.reportsDir);
        }
    }

    async generateReport(id: string, data: ReportData): Promise<string> {
        return new Promise((resolve, reject) => {
            const fileName = `report_${id}.pdf`;
            const filePath = path.join(this.reportsDir, fileName);
            const doc = new PDFDocument({
                margin: 0,
                size: 'A4',
                bufferPages: true,
                info: {
                    Title: `Phoxsee Compliance Report - ${data.url}`,
                    Author: 'Phoxsee Enterprise',
                    Subject: 'Cookie & Privacy Compliance Analysis',
                },
            });

            const stream = fs.createWriteStream(filePath);
            doc.pipe(stream);

            const pageW = doc.page.width;
            const pageH = doc.page.height;
            const ml = 55;
            const mr = 55;
            const contentW = pageW - ml - mr;

            // ── PAGE 1: COVER ──────────────────────────────────────────
            this.renderCoverPage(doc, data, pageW, pageH, ml, contentW);

            // ── PAGE 2+: CONTENT ──────────────────────────────────────
            doc.addPage({ margin: 0 });
            this.renderPageHeader(doc, data, pageW, ml, contentW);

            let y = 85;

            // ── EXECUTIVE SUMMARY ──────────────────────────────────────
            y = this.renderExecutiveSummary(doc, data, y, ml, contentW);

            // ── DISCLAIMER ─────────────────────────────────────────────
            if (y > 520) { doc.addPage({ margin: 0 }); this.renderPageHeader(doc, data, pageW, ml, contentW); y = 85; }
            y = this.renderDisclaimer(doc, y, ml, contentW);

            // ── COMPLIANCE FINDINGS ────────────────────────────────────
            if (data.financialBlock && data.financialBlock.complianceFindings.length > 0) {
                if (y > 500) { doc.addPage({ margin: 0 }); this.renderPageHeader(doc, data, pageW, ml, contentW); y = 85; }
                y = this.renderComplianceFindings(doc, data.financialBlock, y, ml, contentW);
            }

            // ── REGULATORY CONTEXT ─────────────────────────────────────
            if (data.financialBlock && data.financialBlock.regulatoryExposures.length > 0) {
                if (y > 500) { doc.addPage({ margin: 0 }); this.renderPageHeader(doc, data, pageW, ml, contentW); y = 85; }
                y = this.renderRegulatoryContext(doc, data.financialBlock, y, ml, contentW);
            }

            // ── VIOLATIONS ─────────────────────────────────────────────
            if (y > 520) { doc.addPage({ margin: 0 }); this.renderPageHeader(doc, data, pageW, ml, contentW); y = 85; }
            y = this.renderViolations(doc, data, y, ml, contentW);

            // ── COOKIE INTELLIGENCE ────────────────────────────────────
            if (data.cookieIntelligence && data.cookieIntelligence.identifications?.length > 0) {
                if (y > 550) { doc.addPage({ margin: 0 }); this.renderPageHeader(doc, data, pageW, ml, contentW); y = 85; }
                y = this.renderCookieIntelligence(doc, data, y, ml, contentW);
            }

            // ── PAGES SCANNED ──────────────────────────────────────────
            if (data.pagesScanned && data.pagesScanned.length > 1) {
                if (y > 580) { doc.addPage({ margin: 0 }); this.renderPageHeader(doc, data, pageW, ml, contentW); y = 85; }
                y = this.renderPagesScanned(doc, data.pagesScanned, y, ml, contentW);
            }

            // ── METHODOLOGY ────────────────────────────────────────────
            if (y > 600) { doc.addPage({ margin: 0 }); this.renderPageHeader(doc, data, pageW, ml, contentW); y = 85; }
            y = this.renderMethodology(doc, data, y, ml, contentW);

            // ── FOOTER ON ALL PAGES ────────────────────────────────────
            const totalPages = doc.bufferedPageRange().count;
            for (let i = 0; i < totalPages; i++) {
                doc.switchToPage(i);
                this.renderFooter(doc, data, i + 1, totalPages, pageW, pageH);
            }

            doc.end();
            stream.on('finish', () => resolve(filePath));
            stream.on('error', reject);
        });
    }

    // ════════════════════════════════════════════════════════════════════
    //  COVER PAGE
    // ════════════════════════════════════════════════════════════════════
    private renderCoverPage(doc: any, data: ReportData, pageW: number, pageH: number, ml: number, contentW: number): void {
        doc.rect(0, 0, pageW, 8).fill(COLORS.primary);

        doc.rect(0, 8, pageW, 260).fill(COLORS.dark);

        doc.fontSize(14).font('Helvetica-Bold').fillColor(COLORS.primary);
        doc.text('PHOXSEE', ml, 40, { align: 'left' });
        doc.fontSize(9).font('Helvetica').fillColor(COLORS.textLight);
        doc.text('Compliance Audit Platform', ml, 58);

        doc.fontSize(32).font('Helvetica-Bold').fillColor(COLORS.white);
        doc.text('Compliance', ml, 110, { width: contentW });
        doc.text('Audit Report', ml, 148, { width: contentW });

        doc.fontSize(11).font('Helvetica').fillColor(COLORS.textLight);
        doc.text('Comprehensive Cookie, Tracker & Privacy Compliance Analysis', ml, 195);

        doc.fontSize(10).fillColor(COLORS.textLight);
        doc.text(`Generated: ${data.scanDate}`, ml, 225);

        const riskColor = this.getRiskColor(data.riskLevel);
        const badgeW = 180;
        const badgeX = pageW - ml - badgeW;
        doc.roundedRect(badgeX, 110, badgeW, 50, 8).fill(riskColor);
        doc.fontSize(10).font('Helvetica').fillColor(COLORS.white).text('RISK LEVEL', badgeX, 120, { width: badgeW, align: 'center' });
        doc.fontSize(22).font('Helvetica-Bold').text(data.riskLevel, badgeX, 134, { width: badgeW, align: 'center' });

        const boxY = 290;
        doc.roundedRect(ml, boxY, contentW, 60, 6).fillAndStroke(COLORS.cardBg, COLORS.border);
        doc.fontSize(9).font('Helvetica').fillColor(COLORS.textMuted);
        doc.text('SCAN TARGET', ml + 16, boxY + 12);
        doc.fontSize(13).font('Helvetica-Bold').fillColor(COLORS.text);
        doc.text(data.url, ml + 16, boxY + 28, { width: contentW - 32 });

        const statsY = 370;
        const statW = (contentW - 30) / 3;
        const stats = [
            { label: 'FINDINGS', value: String(data.violationsCount), color: data.violationsCount > 0 ? COLORS.amber : COLORS.green },
            { label: 'RISK LEVEL', value: data.riskLevel, color: riskColor },
            { label: 'PAGES', value: String(data.pagesScanned?.length || 1), color: COLORS.blue },
        ];
        stats.forEach((s, i) => {
            const sx = ml + i * (statW + 15);
            doc.roundedRect(sx, statsY, statW, 70, 6).fillAndStroke(COLORS.white, COLORS.border);
            doc.fontSize(9).font('Helvetica').fillColor(COLORS.textMuted);
            doc.text(s.label, sx, statsY + 14, { width: statW, align: 'center' });
            doc.fontSize(20).font('Helvetica-Bold').fillColor(s.color);
            doc.text(s.value, sx, statsY + 32, { width: statW, align: 'center' });
        });

        doc.fontSize(7).font('Helvetica').fillColor(COLORS.textLight);
        doc.text(
            'This report is based on automated technical analysis. Each finding is supported by evidence and mapped to compliance requirements. Consult a qualified privacy professional for compliance decisions.',
            ml, pageH - 80, { width: contentW, align: 'center' }
        );
    }

    // ════════════════════════════════════════════════════════════════════
    //  PAGE HEADER
    // ════════════════════════════════════════════════════════════════════
    private renderPageHeader(doc: any, data: ReportData, pageW: number, ml: number, contentW: number): void {
        doc.rect(0, 0, pageW, 60).fill(COLORS.dark);
        doc.fontSize(10).font('Helvetica-Bold').fillColor(COLORS.primary);
        doc.text('PHOXSEE', ml, 15);
        doc.fontSize(8).font('Helvetica').fillColor(COLORS.textLight);
        doc.text('Compliance Audit Report', ml, 30);
        doc.fontSize(8).fillColor(COLORS.textLight);
        doc.text(data.url, ml, 42, { width: contentW - 200 });

        const riskColor = this.getRiskColor(data.riskLevel);
        doc.roundedRect(pageW - ml - 90, 14, 90, 30, 4).fill(riskColor);
        doc.fontSize(9).font('Helvetica-Bold').fillColor(COLORS.white);
        doc.text(data.riskLevel, pageW - ml - 90, 22, { width: 90, align: 'center' });
    }

    // ════════════════════════════════════════════════════════════════════
    //  EXECUTIVE SUMMARY
    // ════════════════════════════════════════════════════════════════════
    private renderExecutiveSummary(doc: any, data: ReportData, startY: number, ml: number, contentW: number): number {
        let y = startY;

        doc.fontSize(8).font('Helvetica-Bold').fillColor(COLORS.primary);
        doc.text('EXECUTIVE SUMMARY', ml, y);
        y += 16;

        const cardH = 80;
        doc.roundedRect(ml, y, contentW, cardH, 6).fillAndStroke(COLORS.cardBg, COLORS.border);

        let cy = y + 14;

        doc.fontSize(8).font('Helvetica').fillColor(COLORS.textMuted);
        doc.text('TARGET', ml + 16, cy);
        doc.fontSize(10).font('Helvetica-Bold').fillColor(COLORS.text);
        doc.text(data.url, ml + 16, cy + 12, { width: contentW - 32 });

        cy += 32;

        doc.fontSize(8).font('Helvetica').fillColor(COLORS.textMuted);
        doc.text('RISK LEVEL', ml + 16, cy);
        doc.fillColor(this.getRiskColor(data.riskLevel));
        doc.fontSize(12).font('Helvetica-Bold');
        doc.text(data.riskLevel, ml + 16, cy + 12);

        doc.fontSize(8).font('Helvetica').fillColor(COLORS.textMuted);
        doc.text('FINDINGS', ml + 160, cy);
        doc.fillColor(COLORS.amber);
        doc.fontSize(12).font('Helvetica-Bold');
        doc.text(String(data.violationsCount), ml + 160, cy + 12);

        if (data.pagesScanned && data.pagesScanned.length > 1) {
            doc.fontSize(8).font('Helvetica').fillColor(COLORS.textMuted);
            doc.text('PAGES SCANNED', ml + 280, cy);
            doc.fillColor(COLORS.blue);
            doc.fontSize(12).font('Helvetica-Bold');
            doc.text(String(data.pagesScanned.length), ml + 280, cy + 12);
        }

        if (data.cookieIntelligence) {
            doc.fontSize(8).font('Helvetica').fillColor(COLORS.textMuted);
            doc.text('COOKIES', ml + 380, cy);
            doc.fillColor(COLORS.text);
            doc.fontSize(12).font('Helvetica-Bold');
            doc.text(`${data.cookieIntelligence.identified || 0}/${data.cookieIntelligence.totalCookies || 0}`, ml + 380, cy + 12);
        }

        cy += 32;

        doc.fontSize(8).font('Helvetica').fillColor(COLORS.textMuted);
        doc.text(data.summary, ml + 16, cy, { width: contentW - 32 });

        return y + cardH + 12;
    }

    // ════════════════════════════════════════════════════════════════════
    //  DISCLAIMER
    // ════════════════════════════════════════════════════════════════════
    private renderDisclaimer(doc: any, startY: number, ml: number, contentW: number): number {
        const y = startY;
        doc.roundedRect(ml, y, contentW, 55, 6).fillAndStroke(COLORS.amberBg, COLORS.amberBorder);

        doc.fontSize(8).font('Helvetica-Bold').fillColor(COLORS.amber);
        doc.text('ABOUT THIS REPORT', ml + 14, y + 10);

        doc.fontSize(7).font('Helvetica').fillColor(COLORS.text);
        doc.text(
            'This audit analyzes cookies, trackers, scripts, consent mechanisms, and privacy disclosures. Each finding is supported by technical evidence and mapped to relevant compliance requirements under frameworks such as GDPR and CCPA. This is a technical analysis, not legal advice. Consult a qualified privacy professional for compliance decisions.',
            ml + 14, y + 24, { width: contentW - 28 }
        );

        return y + 65;
    }

    // ════════════════════════════════════════════════════════════════════
    //  COMPLIANCE FINDINGS
    // ════════════════════════════════════════════════════════════════════
    private renderComplianceFindings(doc: any, fb: FinancialBlock, startY: number, ml: number, contentW: number): number {
        let y = startY;

        doc.fontSize(8).font('Helvetica-Bold').fillColor(COLORS.primary);
        doc.text('COMPLIANCE FINDINGS', ml, y);
        y += 14;

        for (const finding of fb.complianceFindings) {
            const sevColor = this.getSeverityColor(finding.severity);
            const cardH = 100;
            if (y + cardH > 700) { doc.addPage({ margin: 0 }); y = 85; }

            doc.roundedRect(ml, y, contentW, cardH, 4).fillAndStroke(COLORS.white, COLORS.border);
            doc.rect(ml, y, 4, cardH).fill(sevColor);

            const badgeW = 55;
            doc.roundedRect(ml + contentW - badgeW - 10, y + 8, badgeW, 16, 3).fill(sevColor);
            doc.fontSize(6).font('Helvetica-Bold').fillColor(COLORS.white);
            doc.text(finding.severity.toUpperCase(), ml + contentW - badgeW - 10, y + 12, { width: badgeW, align: 'center' });

            doc.fontSize(9).font('Helvetica-Bold').fillColor(COLORS.text);
            doc.text(finding.category, ml + 14, y + 10, { width: contentW - 90 });

            doc.fontSize(7).font('Helvetica').fillColor(COLORS.text);
            doc.text(finding.finding, ml + 14, y + 24, { width: contentW - 28 });

            doc.fontSize(6).fillColor(COLORS.textMuted);
            doc.text(`Context: ${finding.regulatoryContext}`, ml + 14, y + 44, { width: contentW - 28 });

            doc.fontSize(6).fillColor(COLORS.blue);
            doc.text(`Action: ${finding.recommendedAction}`, ml + 14, y + 64, { width: contentW - 28 });

            if (finding.note) {
                doc.fontSize(5).fillColor(COLORS.textLight);
                doc.text(finding.note, ml + 14, y + 82, { width: contentW - 28 });
            }

            y += cardH + 8;
        }

        return y;
    }

    // ════════════════════════════════════════════════════════════════════
    //  REGULATORY CONTEXT
    // ════════════════════════════════════════════════════════════════════
    private renderRegulatoryContext(doc: any, fb: FinancialBlock, startY: number, ml: number, contentW: number): number {
        let y = startY;

        doc.fontSize(8).font('Helvetica-Bold').fillColor(COLORS.primary);
        doc.text('APPLICABLE REGULATORY PROVISIONS', ml, y);
        y += 14;

        // Table header
        doc.rect(ml, y, contentW, 18).fill(COLORS.dark);
        doc.fontSize(6).font('Helvetica-Bold').fillColor(COLORS.white);
        doc.text('REGULATION', ml + 8, y + 5, { width: 100 });
        doc.text('ARTICLE', ml + 115, y + 5, { width: 80 });
        doc.text('DESCRIPTION', ml + 200, y + 5, { width: 180 });
        doc.text('STATUTORY MAX', ml + 390, y + 5, { width: 130 });
        y += 18;

        for (let i = 0; i < fb.regulatoryExposures.length; i++) {
            const exp = fb.regulatoryExposures[i];
            const bgColor = i % 2 === 0 ? COLORS.white : COLORS.lightGray;
            const rowH = 32;

            if (y + rowH > 720) { doc.addPage({ margin: 0 }); y = 85; }

            doc.rect(ml, y, contentW, rowH).fill(bgColor);

            doc.fontSize(7).font('Helvetica-Bold').fillColor(COLORS.text);
            doc.text(exp.regulation, ml + 8, y + 4, { width: 100 });

            doc.font('Helvetica').fillColor(COLORS.textMuted);
            doc.text(exp.article, ml + 115, y + 4, { width: 80 });

            doc.fontSize(6);
            doc.text(exp.description, ml + 200, y + 4, { width: 180 });

            doc.fillColor(COLORS.text);
            doc.font('Helvetica-Bold');
            doc.text(exp.statutoryMax, ml + 390, y + 4, { width: 130 });

            // Applicability badge
            const appColor = exp.applicability === 'confirmed' ? COLORS.red : exp.applicability === 'possible' ? COLORS.amber : COLORS.textMuted;
            doc.roundedRect(ml + 390, y + 20, 50, 10, 2).fill(appColor);
            doc.fontSize(5).font('Helvetica-Bold').fillColor(COLORS.white);
            doc.text(exp.applicability, ml + 390, y + 22, { width: 50, align: 'center' });

            y += rowH;
        }

        // Remediation note
        y += 10;
        if (y + 40 > 720) { doc.addPage({ margin: 0 }); y = 85; }
        doc.roundedRect(ml, y, contentW, 40, 4).fillAndStroke(COLORS.blueBg, COLORS.blueBorder);
        doc.fontSize(7).font('Helvetica-Bold').fillColor(COLORS.blue);
        doc.text('ABOUT REMEDIATION', ml + 12, y + 8);
        doc.fontSize(7).font('Helvetica').fillColor(COLORS.text);
        doc.text(fb.remediationNote, ml + 12, y + 20, { width: contentW - 24 });
        y += 50;

        return y;
    }

    // ════════════════════════════════════════════════════════════════════
    //  VIOLATIONS
    // ════════════════════════════════════════════════════════════════════
    private renderViolations(doc: any, data: ReportData, startY: number, ml: number, contentW: number): number {
        let y = startY;

        doc.fontSize(8).font('Helvetica-Bold').fillColor(COLORS.primary);
        doc.text('TECHNICAL VIOLATIONS DETECTED', ml, y);
        y += 14;

        if (data.violationsCount === 0) {
            doc.roundedRect(ml, y, contentW, 60, 6).fillAndStroke(COLORS.greenBg, COLORS.greenBorder);
            doc.fontSize(11).font('Helvetica-Bold').fillColor(COLORS.green);
            doc.text('No Violations Found', ml + 16, y + 14, { width: contentW - 32 });
            doc.fontSize(8).font('Helvetica').fillColor(COLORS.textMuted);
            doc.text('No obvious compliance patterns were detected. A manual audit is still recommended.', ml + 16, y + 30, { width: contentW - 32 });
            return y + 72;
        }

        for (let i = 0; i < data.violations.length; i++) {
            const v = data.violations[i];
            const sev = String(v.severity).toUpperCase();
            const sevColor = this.getSeverityColor(v.severity);

            const cardH = 65;
            if (y + cardH > 720) { doc.addPage({ margin: 0 }); y = 85; }

            doc.roundedRect(ml, y, contentW, cardH, 4).fillAndStroke(COLORS.white, COLORS.border);
            doc.rect(ml, y, 4, cardH).fill(sevColor);

            const badgeW = 60;
            doc.roundedRect(ml + contentW - badgeW - 10, y + 8, badgeW, 18, 3).fill(sevColor);
            doc.fontSize(6).font('Helvetica-Bold').fillColor(COLORS.white);
            doc.text(sev, ml + contentW - badgeW - 10, y + 12, { width: badgeW, align: 'center' });

            doc.fontSize(9).font('Helvetica-Bold').fillColor(COLORS.text);
            doc.text(v.type.replace(/_/g, ' '), ml + 14, y + 10, { width: contentW - 90 });

            doc.fontSize(7).font('Helvetica').fillColor(COLORS.textMuted);
            doc.text(v.description, ml + 14, y + 26, { width: contentW - 28 });

            if (v.evidence) {
                doc.fontSize(6).fillColor(COLORS.textLight);
                doc.text(`Evidence: ${v.evidence}`, ml + 14, y + 42, { width: contentW - 28 });
            }

            y += cardH + 6;
        }

        return y;
    }

    // ════════════════════════════════════════════════════════════════════
    //  COOKIE INTELLIGENCE
    // ════════════════════════════════════════════════════════════════════
    private renderCookieIntelligence(doc: any, data: ReportData, startY: number, ml: number, contentW: number): number {
        let y = startY;

        doc.fontSize(8).font('Helvetica-Bold').fillColor(COLORS.primary);
        doc.text('COOKIE INTELLIGENCE', ml, y);
        y += 14;

        const ci = data.cookieIntelligence;

        const statW = (contentW - 20) / 4;
        const statItems = [
            { label: 'TOTAL', value: String(ci.totalCookies || 0) },
            { label: 'IDENTIFIED', value: String(ci.identified || 0) },
            { label: 'UNKNOWN', value: String(ci.unknown || 0) },
            { label: 'CONFIDENCE', value: ci.confidence || 'N/A' },
        ];

        statItems.forEach((s, i) => {
            const sx = ml + i * (statW + 7);
            doc.roundedRect(sx, y, statW, 40, 4).fillAndStroke(COLORS.cardBg, COLORS.border);
            doc.fontSize(7).font('Helvetica').fillColor(COLORS.textMuted);
            doc.text(s.label, sx, y + 8, { width: statW, align: 'center' });
            doc.fontSize(14).font('Helvetica-Bold').fillColor(COLORS.text);
            doc.text(s.value, sx, y + 22, { width: statW, align: 'center' });
        });
        y += 50;

        if (ci.identifications && ci.identifications.length > 0) {
            doc.rect(ml, y, contentW, 18).fill(COLORS.dark);
            doc.fontSize(7).font('Helvetica-Bold').fillColor(COLORS.white);
            doc.text('COOKIE NAME', ml + 8, y + 5, { width: 160 });
            doc.text('COMPANY', ml + 175, y + 5, { width: 140 });
            doc.text('CONFIDENCE', ml + 325, y + 5, { width: 80, align: 'right' });
            doc.text('METHOD', ml + 415, y + 5, { width: 110 });
            y += 18;

            ci.identifications.forEach((ident: any, i: number) => {
                const bgColor = i % 2 === 0 ? COLORS.white : COLORS.lightGray;
                doc.rect(ml, y, contentW, 16).fill(bgColor);
                doc.fontSize(7).font('Helvetica-Bold').fillColor(COLORS.text);
                doc.text(ident.name, ml + 8, y + 4, { width: 160 });
                doc.font('Helvetica').fillColor(COLORS.textMuted);
                doc.text(ident.company || 'Unknown', ml + 175, y + 4, { width: 140 });
                doc.fillColor(COLORS.blue);
                doc.text(ident.confidence, ml + 325, y + 4, { width: 80, align: 'right' });
                doc.fillColor(COLORS.textLight);
                doc.text(ident.method || '', ml + 415, y + 4, { width: 110 });
                y += 16;
            });
        }

        return y + 10;
    }

    // ════════════════════════════════════════════════════════════════════
    //  PAGES SCANNED
    // ════════════════════════════════════════════════════════════════════
    private renderPagesScanned(doc: any, pages: string[], startY: number, ml: number, contentW: number): number {
        let y = startY;

        doc.fontSize(8).font('Helvetica-Bold').fillColor(COLORS.primary);
        doc.text(`PAGES SCANNED (${pages.length})`, ml, y);
        y += 14;

        doc.roundedRect(ml, y, contentW, Math.min(pages.length * 12 + 10, 120), 4).fillAndStroke(COLORS.cardBg, COLORS.border);
        y += 6;

        const maxDisplay = Math.min(pages.length, 8);
        for (let i = 0; i < maxDisplay; i++) {
            doc.fontSize(6).font('Helvetica').fillColor(COLORS.textMuted);
            doc.text(pages[i], ml + 8, y, { width: contentW - 16, lineBreak: false });
            y += 12;
        }
        if (pages.length > maxDisplay) {
            doc.fontSize(6).fillColor(COLORS.textLight);
            doc.text(`... and ${pages.length - maxDisplay} more pages`, ml + 8, y);
            y += 12;
        }

        return y + 10;
    }

    // ════════════════════════════════════════════════════════════════════
    //  METHODOLOGY
    // ════════════════════════════════════════════════════════════════════
    private renderMethodology(doc: any, data: ReportData, startY: number, ml: number, contentW: number): number {
        let y = startY;

        doc.fontSize(8).font('Helvetica-Bold').fillColor(COLORS.primary);
        doc.text('DETECTION METHODOLOGY', ml, y);
        y += 14;

        doc.roundedRect(ml, y, contentW, 65, 4).fillAndStroke(COLORS.cardBg, COLORS.border);
        y += 10;

        const methods = [
            'Fuzzy matching (Fuse.js) — string similarity-based cookie identification',
            'Exact name matching — 100% confidence for known cookies',
            'Pattern detection — regex for known naming conventions',
            'Third-party script detection — identifies external tracking libraries',
        ];

        if (data.cookieIntelligence?.matchMethod) {
            doc.fontSize(7).font('Helvetica-Bold').fillColor(COLORS.text);
            doc.text(`Algorithm: ${data.cookieIntelligence.matchMethod}`, ml + 12, y);
            y += 12;
        }

        doc.fontSize(7).font('Helvetica').fillColor(COLORS.textMuted);
        methods.forEach(m => {
            doc.text(`  ${m}`, ml + 12, y, { width: contentW - 24 });
            y += 11;
        });

        return y + 10;
    }

    // ════════════════════════════════════════════════════════════════════
    //  FOOTER
    // ════════════════════════════════════════════════════════════════════
    private renderFooter(doc: any, data: ReportData, pageNum: number, totalPages: number, pageW: number, pageH: number): void {
        const y = pageH - 35;

        doc.rect(55, y, pageW - 110, 0.5).fill(COLORS.border);

        doc.fontSize(6).font('Helvetica').fillColor(COLORS.textLight);
        doc.text('Phoxsee Compliance Audit | Evidence-backed findings | Not legal advice | Consult qualified counsel', 55, y + 8);

        doc.text(`Page ${pageNum} of ${totalPages}`, 55, y + 8, { width: pageW - 110, align: 'right' });
    }

    private getRiskColor(level: string): string {
        const l = level.toLowerCase();
        if (l.includes('critical')) return '#dc2626';
        if (l.includes('high')) return '#ea580c';
        if (l.includes('medium')) return '#d97706';
        return '#16a34a';
    }

    private getSeverityColor(severity: string): string {
        const s = severity.toLowerCase();
        if (s === 'critical') return '#dc2626';
        if (s === 'high') return '#ea580c';
        if (s === 'medium') return '#d97706';
        return '#2563eb';
    }
}
