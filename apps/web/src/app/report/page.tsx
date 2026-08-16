'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AlertCircle, CheckCircle, ShieldAlert, ArrowRight, Download, Share2, FileText, Globe, ExternalLink, Info } from 'lucide-react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

interface Violation {
    type: string;
    description: string;
    severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'critical' | 'high' | 'medium' | 'low';
    evidence: string;
}

interface RegulatoryExposure {
    regulation: string;
    article: string;
    description: string;
    statutoryMax: string;
    applicability: 'confirmed' | 'possible' | 'theoretical';
    basis: string;
}

interface ComplianceFinding {
    category: string;
    finding: string;
    severity: 'critical' | 'high' | 'medium' | 'low';
    regulatoryContext: string;
    recommendedAction: string;
    note?: string;
}

interface FinancialBlock {
    regulatoryExposures: RegulatoryExposure[];
    complianceFindings: ComplianceFinding[];
    summary: string;
    remediationNote: string;
    disclaimer: string;
}

interface ComplianceReport {
    riskScore: number;
    riskLevel: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    violations: Violation[];
    summary: string;
    financialRiskEstimate: string;
    financialBlock?: FinancialBlock;
}

function ReportContent() {
    const searchParams = useSearchParams();
    const scanId = searchParams.get('id');
    const router = useRouter();

    const [loading, setLoading] = useState(true);
    const [report, setReport] = useState<ComplianceReport | null>(null);
    const [url, setUrl] = useState('');
    const [status, setStatus] = useState<string>('queued');
    const [error, setError] = useState('');
    const [pagesScanned, setPagesScanned] = useState<number>(0);
    const [pagesList, setPagesList] = useState<string[]>([]);

    const downloadPdf = async () => {
        if (!scanId) return;
        try {
            const res = await fetch(`${API_URL}/scan/report/${scanId}/pdf`);
            if (!res.ok) {
                throw new Error('Report not ready yet. Please try again in a moment.');
            }
            const blob = await res.blob();
            const blobUrl = window.URL.createObjectURL(blob);
            window.open(blobUrl, '_blank');
            setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not download the PDF right now.');
        }
    };

    useEffect(() => {
        if (!scanId) {
            router.push('/');
            return;
        }

        let pollInterval: NodeJS.Timeout;

        const fetchReport = async () => {
            try {
                const res = await fetch(`${API_URL}/scan/${scanId}`);
                if (!res.ok) throw new Error('Scan not found');
                const data = await res.json();

                setUrl(data.target_url ?? '');
                setStatus(data.status ?? 'unknown');
                setPagesScanned(data.pages_visited || 0);

                let findings;
                try {
                    findings = typeof data.findings === 'string' ? JSON.parse(data.findings) : data.findings;
                } catch {
                    findings = null;
                }

                if (findings?.scan?.pagesScanned) {
                    setPagesList(findings.scan.pagesScanned);
                }

                if (data.status === 'completed' && findings && findings.report) {
                    setReport(findings.report);
                    setLoading(false);
                    clearInterval(pollInterval);
                } else if (data.status === 'failed') {
                    setLoading(false);
                    clearInterval(pollInterval);
                }
            } catch (e) {
                console.error('Report fetch error:', e);
                if (e instanceof SyntaxError) return;
                setError('Unable to load this report right now. Please refresh or start a new scan.');
                setLoading(false);
                clearInterval(pollInterval);
            }
        };

        fetchReport();
        pollInterval = setInterval(fetchReport, 3000);

        return () => clearInterval(pollInterval);
    }, [scanId, router]);

    if (loading || status === 'queued' || status === 'processing') {
        return (
            <div className="flex h-screen items-center justify-center bg-background">
                <div className="text-center">
                    <div className="h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto"></div>
                    <p className="mt-4 text-muted-foreground font-medium">Analyzing compliance status for {url || 'site'}...</p>
                    <p className="text-sm text-muted-foreground mt-2">Status: {status.toUpperCase()}</p>
                </div>
            </div>
        );
    }

    if (!report) return (
        <div className="flex h-screen items-center justify-center bg-background text-muted-foreground">
            <div className="text-center">
                <AlertCircle className="w-12 h-12 mx-auto mb-4 text-red-500" />
                <h2 className="text-xl font-bold text-foreground">Report unavailable</h2>
                <p>We could not retrieve the audit data. Please try scanning again.</p>
                {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
                <Link href="/">
                    <Button className="mt-6">Back to Home</Button>
                </Link>
            </div>
        </div>
    );

    const isHighRisk = report.riskScore > 40;
    const fb = report.financialBlock;

    return (
        <div className="min-h-screen bg-muted/20 p-6 md:p-12 font-sans text-foreground">
            <div className="max-w-6xl mx-auto space-y-8">
                {/* Header Section */}
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-border pb-6">
                    <div>
                        <div className="flex items-center gap-3 mb-2">
                            <h1 className="text-3xl font-bold tracking-tight">Compliance Audit</h1>
                            <Badge variant={isHighRisk ? "destructive" : "outline"} className={!isHighRisk ? "bg-green-100 text-green-700 border-green-200" : ""}>
                                {report.riskLevel} RISK
                            </Badge>
                        </div>
                        <p className="text-muted-foreground">Audit Target: <span className="font-mono text-foreground">{url}</span></p>
                        {pagesScanned > 1 && (
                            <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                                <Globe className="h-3 w-3" /> {pagesScanned} pages scanned
                            </p>
                        )}
                    </div>
                    <div className="flex gap-3">
                        <Button variant="outline" className="gap-2" disabled title="Sharing links are coming soon"><Share2 className="w-4 h-4" /> Share</Button>
                        <Button className="gap-2 shadow-md" onClick={downloadPdf}><Download className="w-4 h-4" /> Download PDF</Button>
                    </div>
                </div>
                {error && (
                    <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-center gap-3">
                        <AlertCircle className="w-5 h-5 text-red-600" />
                        <p className="text-red-800 text-sm">{error}</p>
                    </div>
                )}

                {/* Executive Summary Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Risk Score */}
                    <Card className={`border-l-4 ${isHighRisk ? 'border-l-red-500' : 'border-l-green-500'} shadow-sm`}>
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Compliance Risk Score</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="flex items-end gap-2">
                                <span className={`text-6xl font-extrabold ${isHighRisk ? 'text-red-600' : 'text-green-600'}`}>{report.riskScore}</span>
                                <span className="text-muted-foreground mb-2 font-medium">/ 100</span>
                            </div>
                            <p className="mt-2 text-sm text-muted-foreground">
                                {isHighRisk
                                    ? 'Multiple compliance findings detected. Review the evidence-backed findings below and consult your privacy team.'
                                    : 'Few or no compliance findings detected. A manual audit is still recommended for full coverage.'}
                            </p>
                        </CardContent>
                    </Card>

                    {/* Summary */}
                    <Card className="shadow-sm border-border">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Scan Summary</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <p className="text-sm text-foreground">{report.summary}</p>
                            <p className="text-xs text-muted-foreground mt-3">{report.financialRiskEstimate}</p>
                        </CardContent>
                    </Card>
                </div>

                {/* Disclaimer Banner */}
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
                    <Info className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" />
                    <div className="text-sm text-amber-800">
                        <p className="font-semibold mb-1">About This Report</p>
                        <p>This audit analyzes cookies, trackers, scripts, consent mechanisms, and privacy disclosures. Each finding is supported by technical evidence and mapped to relevant compliance requirements under frameworks such as GDPR and CCPA. This is a technical analysis, not legal advice. Consult a qualified privacy professional for compliance decisions.</p>
                    </div>
                </div>

                {/* Compliance Findings */}
                {fb && fb.complianceFindings.length > 0 && (
                    <Card className="shadow-sm border-border">
                        <CardHeader className="border-b border-border/50 bg-muted/10">
                            <CardTitle className="flex items-center gap-2">
                                <ShieldAlert className="w-5 h-5 text-amber-600" />
                                Compliance Findings ({fb.complianceFindings.length})
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            <div className="divide-y divide-border">
                                {fb.complianceFindings.map((finding, i) => (
                                    <div key={i} className="p-6 hover:bg-muted/20 transition-colors">
                                        <div className="flex items-center gap-3 mb-2">
                                            <Badge variant="outline" className={
                                                finding.severity === 'critical' ? 'bg-red-50 text-red-700 border-red-200' :
                                                finding.severity === 'high' ? 'bg-orange-50 text-orange-700 border-orange-200' :
                                                finding.severity === 'medium' ? 'bg-yellow-50 text-yellow-700 border-yellow-200' :
                                                'bg-blue-50 text-blue-700 border-blue-200'
                                            }>
                                                {finding.severity.toUpperCase()}
                                            </Badge>
                                            <h4 className="font-semibold text-foreground">{finding.category}</h4>
                                        </div>
                                        <p className="text-sm text-foreground mb-2">{finding.finding}</p>
                                        <p className="text-xs text-muted-foreground mb-2">
                                            <span className="font-medium">Regulatory context:</span> {finding.regulatoryContext}
                                        </p>
                                        <p className="text-xs text-foreground bg-muted/50 p-2 rounded border border-border">
                                            <span className="font-medium">Recommended action:</span> {finding.recommendedAction}
                                        </p>
                                        {finding.note && (
                                            <p className="text-xs text-muted-foreground mt-2 font-mono">{finding.note}</p>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </CardContent>
                    </Card>
                )}

                {/* Regulatory Context */}
                {fb && fb.regulatoryExposures.length > 0 && (
                    <Card className="shadow-sm border-border">
                        <CardHeader className="border-b border-border/50 bg-muted/10">
                            <CardTitle className="flex items-center gap-2">
                                <FileText className="w-5 h-5 text-primary" />
                                Applicable Regulatory Provisions
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            <div className="divide-y divide-border">
                                {fb.regulatoryExposures.map((exp, i) => (
                                    <div key={i} className="px-6 py-4 hover:bg-muted/20 transition-colors">
                                        <div className="flex items-center justify-between mb-1">
                                            <div className="flex items-center gap-2">
                                                <span className="font-semibold text-sm text-foreground">{exp.regulation}</span>
                                                <span className="text-xs text-muted-foreground font-mono">{exp.article}</span>
                                            </div>
                                            <Badge variant="outline" className={
                                                exp.applicability === 'confirmed' ? 'bg-red-50 text-red-700 border-red-200' :
                                                exp.applicability === 'possible' ? 'bg-yellow-50 text-yellow-700 border-yellow-200' :
                                                'bg-gray-50 text-gray-700 border-gray-200'
                                            }>
                                                {exp.applicability}
                                            </Badge>
                                        </div>
                                        <p className="text-sm text-muted-foreground mb-1">{exp.description}</p>
                                        <p className="text-xs text-foreground font-medium">{exp.statutoryMax}</p>
                                        <p className="text-xs text-muted-foreground mt-1">Basis: {exp.basis}</p>
                                    </div>
                                ))}
                            </div>
                        </CardContent>
                    </Card>
                )}

                {/* Remediation Note */}
                {fb && (
                    <Card className="shadow-sm border-border bg-blue-50/50 border-blue-200">
                        <CardContent className="py-6">
                            <div className="flex items-start gap-3">
                                <Info className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
                                <div>
                                    <p className="text-sm font-semibold text-blue-800 mb-1">About Remediation</p>
                                    <p className="text-sm text-blue-700">{fb.remediationNote}</p>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                )}

                {/* Pages Scanned */}
                {pagesList.length > 1 && (
                    <Card className="shadow-sm border-border">
                        <CardHeader className="border-b border-border/50 bg-muted/10">
                            <CardTitle className="flex items-center gap-2">
                                <Globe className="w-5 h-5 text-primary" />
                                Pages Scanned ({pagesList.length})
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="max-h-48 overflow-y-auto space-y-1">
                                {pagesList.map((page, i) => (
                                    <p key={i} className="text-xs font-mono text-muted-foreground truncate">{page}</p>
                                ))}
                            </div>
                        </CardContent>
                    </Card>
                )}

                {/* Violations List */}
                <Card className="shadow-sm border-border">
                    <CardHeader className="border-b border-border/50 bg-muted/10">
                        <CardTitle className="flex items-center gap-2">
                            <ShieldAlert className="w-5 h-5 text-destructive" />
                            Technical Violations Detected
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-0">
                        {report.violations.length === 0 ? (
                            <div className="p-12 text-center">
                                <CheckCircle className="w-16 h-16 text-green-500 mx-auto mb-4" />
                                <h3 className="text-xl font-bold text-green-700">No Violations Found!</h3>
                                <p className="text-muted-foreground">No obvious compliance patterns were detected. A manual audit is still recommended.</p>
                            </div>
                        ) : (
                            <div className="divide-y divide-border">
                                {report.violations.map((violation, index) => (
                                    <div key={index} className="p-6 hover:bg-muted/20 transition-colors flex gap-4">
                                        <div className="mt-1 flex-shrink-0">
                                            {String(violation.severity).toUpperCase() === 'CRITICAL' ? (
                                                <AlertCircle className="w-5 h-5 text-red-600" />
                                            ) : (
                                                <AlertCircle className="w-5 h-5 text-yellow-600" />
                                            )}
                                        </div>
                                        <div className="flex-1">
                                            <div className="flex items-center gap-3 mb-1">
                                                <h4 className="font-semibold text-foreground text-lg">{violation.type.replace(/_/g, ' ')}</h4>
                                                <Badge variant="outline" className="text-xs">{String(violation.severity).toUpperCase()}</Badge>
                                            </div>
                                            <p className="text-muted-foreground mb-3">{violation.description}</p>
                                            <div className="bg-muted/50 p-3 rounded-lg border border-border text-xs font-mono text-muted-foreground break-all">
                                                <strong>Evidence:</strong> {violation.evidence}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* CTA Section */}
                <div className="bg-primary text-primary-foreground rounded-2xl p-10 md:p-16 text-center relative overflow-hidden shadow-2xl">
                    <div className="relative z-10 max-w-2xl mx-auto space-y-4">
                        <h2 className="text-3xl font-bold">Next steps for your team</h2>
                        <p className="text-primary-foreground/80 text-lg">
                            Download this report and review it with your legal/privacy lead. Each finding includes technical evidence and remediation guidance.
                        </p>
                        <div className="flex flex-col sm:flex-row gap-3 justify-center">
                            <Button size="lg" variant="secondary" className="h-14 px-8 text-lg font-bold shadow-lg w-full sm:w-auto" onClick={downloadPdf}>
                                Download PDF <ArrowRight className="ml-2 w-5 h-5" />
                            </Button>
                            <Link href="/dashboard">
                                <Button size="lg" variant="outline" className="h-14 px-8 text-lg font-bold w-full sm:w-auto">
                                    Return to Dashboard
                                </Button>
                            </Link>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default function ReportPage() {
    return (
        <Suspense fallback={<div className="flex h-screen items-center justify-center">Loading Report...</div>}>
            <ReportContent />
        </Suspense>
    );
}
