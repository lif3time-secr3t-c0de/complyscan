'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Activity, Database, FileText, RefreshCw, ShieldCheck } from 'lucide-react';
import AppHeader from '@/components/AppHeader';
import { getAuthHeaders, getAuthToken } from '@/lib/simpleAuth';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

interface QueueMetrics {
    waiting: number;
    active: number;
    completed: number;
    failed: number;
    delayed: number;
}

export default function AdminPage() {
    const router = useRouter();
    const [queueMetrics, setQueueMetrics] = useState<QueueMetrics | null>(null);
    const [scanCount, setScanCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const fetchData = useCallback(async () => {
        try {
            setLoading(true);
            const [metricsRes, scansRes] = await Promise.all([
                fetch(`${API_URL}/queue/metrics`, { headers: { ...getAuthHeaders() } }),
                fetch(`${API_URL}/scans`, { headers: { ...getAuthHeaders() } })
            ]);

            if (!metricsRes.ok || !scansRes.ok) {
                if (metricsRes.status === 401 || scansRes.status === 401) {
                    router.replace('/login?next=/admin');
                    return;
                }
                throw new Error('Failed to fetch admin metrics');
            }

            const metrics = await metricsRes.json();
            const scans = await scansRes.json();
            setQueueMetrics(metrics);
            setScanCount(Array.isArray(scans) ? scans.length : 0);
            setError('');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to load admin data');
        } finally {
            setLoading(false);
        }
    }, [router]);

    useEffect(() => {
        const token = getAuthToken();
        if (!token) {
            router.replace('/login?next=/admin');
            return;
        }
        fetchData();
    }, [fetchData, router]);

    return (
        <div className="min-h-screen bg-slate-950 text-white flex flex-col">
            <AppHeader />
            <main className="flex-1 container mx-auto px-4 sm:px-6 py-8">
                <div className="max-w-5xl mx-auto space-y-6">
                    <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                            <div className="w-12 h-12 rounded-xl bg-blue-600 flex items-center justify-center">
                                <ShieldCheck className="w-6 h-6" />
                            </div>
                            <div>
                                <h1 className="text-2xl font-bold">Admin Overview</h1>
                                <p className="text-slate-300 text-sm">Authenticated operational metrics for this build</p>
                            </div>
                        </div>
                        <Button variant="outline" onClick={fetchData} className="gap-2">
                            <RefreshCw className="w-4 h-4" /> Refresh
                        </Button>
                    </div>

                    {error && (
                        <div className="rounded-lg border border-red-500/50 bg-red-500/10 p-3 text-red-200 text-sm">
                            {error}
                        </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <Card className="bg-slate-900 border-slate-800">
                            <CardHeader>
                                <CardTitle className="text-sm text-slate-300 flex items-center gap-2">
                                    <FileText className="w-4 h-4" /> Recent Scans
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <p className="text-3xl font-bold">{loading ? '-' : scanCount}</p>
                            </CardContent>
                        </Card>

                        <Card className="bg-slate-900 border-slate-800">
                            <CardHeader>
                                <CardTitle className="text-sm text-slate-300 flex items-center gap-2">
                                    <Activity className="w-4 h-4" /> Queue Active
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <p className="text-3xl font-bold">{loading || !queueMetrics ? '-' : queueMetrics.active}</p>
                            </CardContent>
                        </Card>

                        <Card className="bg-slate-900 border-slate-800">
                            <CardHeader>
                                <CardTitle className="text-sm text-slate-300 flex items-center gap-2">
                                    <Database className="w-4 h-4" /> Queue Waiting
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <p className="text-3xl font-bold">{loading || !queueMetrics ? '-' : queueMetrics.waiting}</p>
                            </CardContent>
                        </Card>
                    </div>

                    <Card className="bg-slate-900 border-slate-800">
                        <CardHeader className="flex flex-row items-center justify-between">
                            <CardTitle>Queue Status</CardTitle>
                            <Badge variant="outline">Bull Board</Badge>
                        </CardHeader>
                        <CardContent className="space-y-4 text-slate-200">
                            <p>
                                Worker controls and protected admin APIs are disabled in this public build.
                                Use Bull Board for queue inspection.
                            </p>
                            <Link href={`${API_URL}/admin/queues`} target="_blank">
                                <Button>Open Queue Dashboard</Button>
                            </Link>
                        </CardContent>
                    </Card>
                </div>
            </main>
        </div>
    );
}

