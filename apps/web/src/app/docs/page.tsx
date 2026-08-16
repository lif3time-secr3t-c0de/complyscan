import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Code, ShieldCheck, Zap, CheckCircle } from 'lucide-react';
import AppHeader from '@/components/AppHeader';
import CopyButton from '@/components/CopyButton';

export default function DocsPage() {
    return (
        <div className="min-h-screen bg-background">
            <AppHeader />
            <main className="container mx-auto px-6 py-24">
                <div className="text-center mb-16">
                    <Badge className="mb-4 px-4 py-1.5 text-sm font-medium border-primary/20 bg-primary/5 text-primary rounded-full">
                        Documentation
                    </Badge>
                    <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight mb-6">
                        Developer Documentation
                    </h1>
                    <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
                        Integrate Phoxsee compliance scanning into your workflow. Estimates are calculations, not legal advice.
                    </p>
                </div>

                <div className="max-w-4xl mx-auto space-y-12">
                    {/* Quick Start */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-3">
                                <Zap className="w-6 h-6 text-primary" />
                                Quick Start
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            <div>
                                <h3 className="font-semibold mb-3">1. Choose your API URL</h3>
                                <p className="text-sm text-muted-foreground mb-4">
                                    Local default is <code>http://localhost:3001</code>. This build uses public scan endpoints.
                                </p>
                            </div>

                            <div>
                                <h3 className="font-semibold mb-3">2. Start a scan</h3>
                                <p className="text-sm text-muted-foreground mb-4">
                                    Send a POST request to start scanning a website.
                                </p>
                                <div className="relative">
                                    <pre className="bg-stone-950 text-stone-50 p-4 rounded-xl overflow-x-auto text-xs font-mono border border-stone-800 shadow-inner">
{`curl -X POST https://api.phoxsee.com/scan \\
  -H "Content-Type: application/json" \\
  -d '{"url": "https://example.com"}'`}
                                    </pre>
                                    <CopyButton text={`curl -X POST https://api.phoxsee.com/scan \\
  -H "Content-Type: application/json" \\
  -d '{"url": "https://example.com"}'`} className="absolute top-2 right-2" />
                                </div>
                            </div>

                            <div>
                                <h3 className="font-semibold mb-3">3. Get the report</h3>
                                <p className="text-sm text-muted-foreground mb-4">
                                    Poll the scan endpoint until status is &quot;completed&quot;.
                                </p>
                                <div className="relative">
                                    <pre className="bg-stone-950 text-stone-50 p-4 rounded-xl overflow-x-auto text-xs font-mono border border-stone-800 shadow-inner">
{`curl https://api.phoxsee.com/scan/SCAN_ID`}
                                    </pre>
                                    <CopyButton text={`curl https://api.phoxsee.com/scan/SCAN_ID`} className="absolute top-2 right-2" />
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* API Reference */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-3">
                                <Code className="w-6 h-6 text-primary" />
                                API Reference
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            <div>
                                <h3 className="font-semibold mb-3">Authentication</h3>
                                <p className="text-sm text-muted-foreground mb-4">
                                    Simple bearer-token auth is enabled for dashboard/admin APIs. Public scan + report endpoints remain open.
                                </p>
                            </div>

                            <div>
                                <h3 className="font-semibold mb-3">Endpoints</h3>
                                <div className="space-y-4">
                                    <div className="border rounded-lg p-4">
                                        <div className="font-mono text-sm font-semibold mb-2">POST /scan</div>
                                        <p className="text-sm text-muted-foreground mb-2">Start a new compliance scan.</p>
                                        <div className="text-xs text-muted-foreground">
                                            <strong>Body:</strong> {`{"url": "https://example.com"}`}
                                        </div>
                                    </div>

                                    <div className="border rounded-lg p-4">
                                        <div className="font-mono text-sm font-semibold mb-2">GET /scan/:id</div>
                                        <p className="text-sm text-muted-foreground mb-2">Get scan results.</p>
                                        <div className="text-xs text-muted-foreground">
                                            <strong>Returns:</strong> Scan object with findings when completed.
                                        </div>
                                    </div>

                                    <div className="border rounded-lg p-4">
                                        <div className="font-mono text-sm font-semibold mb-2">GET /scans</div>
                                        <p className="text-sm text-muted-foreground mb-2">List recent scans (requires Bearer token).</p>
                                        <div className="text-xs text-muted-foreground">
                                            <strong>Returns:</strong> Array of scan objects.
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* SDK Status */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-3">
                                <ShieldCheck className="w-6 h-6 text-primary" />
                                SDK Status & Disclaimers
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4 text-sm text-muted-foreground">
                            <p>Script loader and consent banner automation are not included in this build. Use the HTTP API above for scans.</p>
                            <p>Financial exposure outputs use standard GDPR (up to 4% of global revenue) and CCPA ($2,500-$7,500 per violation) calculators. They are estimates only and not legal advice.</p>
                            <p>Cookie signature counts are based on the documented list in the accuracy disclaimer. Unknown cookies are reported transparently rather than guessed.</p>
                        </CardContent>
                    </Card>
                </div>
            </main>
        </div>
    );
}

