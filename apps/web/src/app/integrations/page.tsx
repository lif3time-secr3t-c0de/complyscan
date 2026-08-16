'use client';

import { useState } from 'react';
import Link from 'next/link';
import AppHeader from '@/components/AppHeader';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Copy, CheckCircle, ExternalLink, Webhook, Shield, Zap, GitBranch, Terminal, ArrowRight } from 'lucide-react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

const STEPS = [
    {
        title: 'Generate an API Key',
        description: 'Go to Settings > API and create a new key.',
        link: '/user/settings',
        linkLabel: 'Open Settings',
    },
    {
        title: 'Set the Secret',
        description: 'Add PHOXSEE_API_KEY to your repository secrets.',
        code: 'GitHub repo > Settings > Secrets > Actions > New repository secret\nName: PHOXSEE_API_KEY\nValue: px_live_your_key_here',
    },
    {
        title: 'Add the Workflow',
        description: 'Copy the workflow file into .github/workflows/phoxsee.yml',
        code: `name: Phoxsee Privacy Gate

on:
  push:
    branches: [main, staging]
  pull_request:
    branches: [main]

jobs:
  privacy-scan:
    runs-on: ubuntu-latest
    steps:
      - name: Run Phoxsee Scan
        id: phoxsee
        run: |
          RESULT=$(curl -s -X POST "${API_URL}/api/v1/scan" \\
            -H "Authorization: Bearer \${{ secrets.PHOXSEE_API_KEY }}" \\
            -H "Content-Type: application/json" \\
            -d '{"url":"https://your-staging.example.com","depth":"standard","failOnRiskAbove":50}')

          SCAN_ID=$(echo $RESULT | jq -r '.scanId')
          echo "scan_id=$SCAN_ID" >> $GITHUB_OUTPUT

          # Poll until complete
          while true; do
            STATUS=$(curl -s "${API_URL}/api/v1/scan/$SCAN_ID" \\
              -H "Authorization: Bearer \${{ secrets.PHOXSEE_API_KEY }}" | jq -r '.status')
            if [ "$STATUS" = "completed" ]; then break; fi
            if [ "$STATUS" = "failed" ]; then echo "Scan failed"; exit 1; fi
            sleep 10
          done

          # Get result
          RESULT=$(curl -s "${API_URL}/api/v1/scan/$SCAN_ID" \\
            -H "Authorization: Bearer \${{ secrets.PHOXSEE_API_KEY }}")
          GATE=$(echo $RESULT | jq -r '.buildGate.passed')
          SCORE=$(echo $RESULT | jq -r '.riskScore')

          echo "risk_score=$SCORE" >> $GITHUB_OUTPUT
          echo "build_gate=$GATE" >> $GITHUB_OUTPUT

      - name: Block deploy if risk too high
        if: steps.phoxsee.outputs.build_gate == 'false'
        run: |
          echo "Privacy scan FAILED: Risk score \${{ steps.phoxsee.outputs.risk_score }} exceeds threshold"
          exit 1

      - name: Deploy
        if: steps.phoxsee.outputs.build_gate == 'true'
        run: echo "Privacy scan passed. Deploying..."`,
    },
    {
        title: 'Test It',
        description: 'Push a commit to main or trigger manually.',
        code: `# Manual trigger via API
curl -X POST "${API_URL}/api/v1/scan" \\
  -H "Authorization: Bearer px_live_your_key" \\
  -H "Content-Type: application/json" \\
  -d '{"url":"https://example.com","depth":"quick","failOnRiskAbove":50}'`,
    },
];

function CopyButton({ text }: { text: string }) {
    const [copied, setCopied] = useState(false);

    const handleCopy = async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    return (
        <button
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs font-medium transition hover:bg-muted/80"
        >
            {copied ? <CheckCircle className="h-3 w-3 text-green-600" /> : <Copy className="h-3 w-3" />}
            {copied ? 'Copied' : 'Copy'}
        </button>
    );
}

export default function IntegrationsPage() {
    const [activeStep, setActiveStep] = useState(0);

    return (
        <div className="min-h-screen bg-background">
            <AppHeader />
            <main className="mx-auto max-w-4xl px-4 py-12">
                <div className="mb-8">
                    <h1 className="text-3xl font-bold tracking-tight">CI/CD Integrations</h1>
                    <p className="mt-2 text-muted-foreground">
                        Plug Phoxsee into your deployment pipeline. Every code push is automatically scanned for privacy compliance.
                    </p>
                </div>

                {/* Feature Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-10">
                    <Card className="border-primary/20 bg-primary/5">
                        <CardContent className="pt-6">
                            <Shield className="h-8 w-8 text-primary mb-3" />
                            <h3 className="font-semibold">Build Gate</h3>
                            <p className="text-sm text-muted-foreground mt-1">
                                Block deployments when risk score exceeds your threshold.
                            </p>
                        </CardContent>
                    </Card>
                    <Card className="border-primary/20 bg-primary/5">
                        <CardContent className="pt-6">
                            <Webhook className="h-8 w-8 text-primary mb-3" />
                            <h3 className="font-semibold">Webhook Callbacks</h3>
                            <p className="text-sm text-muted-foreground mt-1">
                                Get HMAC-signed results POSTed to your endpoint.
                            </p>
                        </CardContent>
                    </Card>
                    <Card className="border-primary/20 bg-primary/5">
                        <CardContent className="pt-6">
                            <Zap className="h-8 w-8 text-primary mb-3" />
                            <h3 className="font-semibold">Fast Scans</h3>
                            <p className="text-sm text-muted-foreground mt-1">
                                Quick scans take ~10 seconds. Standard takes ~1-2 minutes.
                            </p>
                        </CardContent>
                    </Card>
                </div>

                {/* Setup Steps */}
                <div className="space-y-6">
                    {STEPS.map((step, i) => (
                        <Card
                            key={i}
                            className={`shadow-sm cursor-pointer transition ${
                                activeStep === i ? 'border-primary ring-1 ring-primary/20' : 'border-border'
                            }`}
                            onClick={() => setActiveStep(i)}
                        >
                            <CardHeader className="pb-3">
                                <CardTitle className="flex items-center gap-3 text-base">
                                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                                        {i + 1}
                                    </span>
                                    {step.title}
                                    {activeStep === i && (
                                        <Badge variant="secondary" className="ml-auto">Active</Badge>
                                    )}
                                </CardTitle>
                            </CardHeader>
                            {activeStep === i && (
                                <CardContent className="pt-0">
                                    <p className="text-sm text-muted-foreground mb-4">{step.description}</p>
                                    {step.code && (
                                        <div className="relative">
                                            <pre className="overflow-x-auto rounded-lg bg-slate-900 p-4 text-xs text-slate-100 font-mono whitespace-pre-wrap">
                                                {step.code}
                                            </pre>
                                            <div className="absolute top-2 right-2">
                                                <CopyButton text={step.code} />
                                            </div>
                                        </div>
                                    )}
                                    {step.link && (
                                        <Link href={step.link}>
                                            <Button variant="outline" size="sm" className="mt-3 gap-2">
                                                {step.linkLabel} <ArrowRight className="h-3 w-3" />
                                            </Button>
                                        </Link>
                                    )}
                                </CardContent>
                            )}
                        </Card>
                    ))}
                </div>

                {/* API Reference */}
                <Card className="mt-10 shadow-sm">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Terminal className="h-5 w-5" />
                            API Reference
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div>
                            <h4 className="font-semibold text-sm">POST /api/v1/scan</h4>
                            <p className="text-xs text-muted-foreground mt-1">Start a scan. Requires API key in Authorization header.</p>
                            <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100 font-mono whitespace-pre-wrap">
{`{
  "url": "https://example.com",
  "depth": "quick | standard | deep",
  "maxPages": 50,
  "callbackUrl": "https://your-ci.com/webhook",
  "buildId": "gh-run-12345",
  "failOnRiskAbove": 50
}`}
                            </pre>
                        </div>
                        <div>
                            <h4 className="font-semibold text-sm">GET /api/v1/scan/:id</h4>
                            <p className="text-xs text-muted-foreground mt-1">Poll scan status. Returns buildGate object when failOnRiskAbove is set.</p>
                        </div>
                        <div>
                            <h4 className="font-semibold text-sm">Rate Limits</h4>
                            <p className="text-xs text-muted-foreground mt-1">100 requests per hour per API key. X-RateLimit-Remaining header is returned.</p>
                        </div>
                    </CardContent>
                </Card>
            </main>
        </div>
    );
}
