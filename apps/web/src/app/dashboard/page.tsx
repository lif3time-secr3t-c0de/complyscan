'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { 
    History, Plus, ExternalLink, Search, TrendingUp, AlertTriangle, 
    CheckCircle, RefreshCw, Eye, Download, Clock, Target, Zap, User, Sparkles
} from 'lucide-react';
import AppHeader from '@/components/AppHeader';
import { getAuthHeaders, getAuthToken } from '@/lib/simpleAuth';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

interface ScanRecord {
    id: string;
    target_url: string;
    status: string;
    risk_score: number;
    created_at: string;
    scan_duration?: number;
}

export default function DashboardPage() {
    const router = useRouter();
    const [scans, setScans] = useState<ScanRecord[]>([]);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const scansCountRef = useRef(0);
    scansCountRef.current = scans.length;

    const fetchScans = useCallback(async (isRefresh = false) => {
        if (isRefresh) setRefreshing(true);
        
        const maxRetries = 3;
        
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 10000);
                
                const res = await fetch(`${API_URL}/scans`, {
                    headers: {
                        ...getAuthHeaders()
                    },
                    signal: controller.signal
                });
                
                clearTimeout(timeoutId);
                
                if (!res.ok) {
                    if (res.status === 401) {
                        router.replace('/login?next=/dashboard');
                        return;
                    }
                    const errorData = await res.json().catch(() => ({}));
                    throw new Error(errorData.error || `Failed to fetch scans: ${res.status} ${res.statusText}`);
                }
                
                const data = await res.json();
                setScans(data);
                setError('');
                return;
                
            } catch (err) {
                console.error(`Scan fetch attempt ${attempt} failed:`, err);
                
                if (attempt < maxRetries) {
                    await new Promise(resolve => setTimeout(resolve, 1000 * Math.pow(2, attempt - 1)));
                    continue;
                }
                
                const errorMessage = err instanceof Error ? 
                    (err.name === 'AbortError' ? 'Request timed out. Please check your connection.' : err.message) :
                    'Unable to load scans. Please try again.';
                
                if (scansCountRef.current > 0) {
                    console.warn('Using cached scan data due to API failure');
                    setError('');
                } else {
                    setError(errorMessage);
                }
            } finally {
                if (attempt === maxRetries) {
                    setLoading(false);
                    setRefreshing(false);
                }
            }
        }
    }, [router]);

    useEffect(() => {
        const token = getAuthToken();
        if (!token) {
            router.replace('/login?next=/dashboard');
            return;
        }
        fetchScans();
    }, [fetchScans, router]);

    const handleRefresh = () => {
        fetchScans(true);
    };

    const downloadPdf = async (scanId: string) => {
        try {
            const res = await fetch(`${API_URL}/scan/report/${scanId}/pdf`);
            if (!res.ok) {
                throw new Error('Report not available yet. Please try again in a moment.');
            }
            const blob = await res.blob();
            const blobUrl = window.URL.createObjectURL(blob);
            window.open(blobUrl, '_blank');
            setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not download PDF right now.');
        }
    };

    // Separate scans into "Your Scans" and "Demo Scans"
    const isDemoScan = (scan: ScanRecord) => {
        // Demo scans are typically:
        // 1. Scans of popular demo/test domains
        // 2. Scans with specific patterns
        // 3. Scans created during initial setup
        const demoDomains = [
            'example.com', 'test.com', 'demo.com', 'phoxsee.com', 
            'google.com', 'facebook.com', 'amazon.com', 'netflix.com'
        ];
        
        return demoDomains.some(domain => 
            scan.target_url.toLowerCase().includes(domain)
        );
    };

    const yourScans = scans.filter(scan => !isDemoScan(scan));
    const demoScans = scans.filter(scan => isDemoScan(scan));
    
    const completedScans = scans.filter(s => s.status === 'completed');
    const pendingScans = scans.filter(s => s.status === 'queued' || s.status === 'processing');
    const highRiskScans = completedScans.filter(s => s.risk_score > 50);
    const avgRiskScore = completedScans.length > 0 
        ? Math.round(completedScans.reduce((sum, s) => sum + (s.risk_score || 0), 0) / completedScans.length)
        : 0;

    const getStatusColor = (scan: ScanRecord) => {
        if (scan.status === 'queued') return 'bg-yellow-500';
        if (scan.status === 'processing') return 'bg-blue-500 animate-pulse';
        if (scan.status === 'failed') return 'bg-red-500';
        if (scan.risk_score > 70) return 'bg-red-500';
        if (scan.risk_score > 40) return 'bg-yellow-500';
        return 'bg-green-500';
    };

    const getStatusBadge = (scan: ScanRecord) => {
        if (scan.status === 'queued') return { text: 'Queued', variant: 'secondary' as const, className: 'bg-yellow-100 text-yellow-800' };
        if (scan.status === 'processing') return { text: 'Scanning...', variant: 'secondary' as const, className: 'bg-blue-100 text-blue-800 animate-pulse' };
        if (scan.status === 'failed') return { text: 'Failed', variant: 'destructive' as const, className: '' };
        if (scan.risk_score > 70) return { text: `Critical: ${scan.risk_score}`, variant: 'destructive' as const, className: '' };
        if (scan.risk_score > 40) return { text: `Warning: ${scan.risk_score}`, variant: 'secondary' as const, className: 'bg-yellow-100 text-yellow-800' };
        return { text: 'Compliant', variant: 'default' as const, className: 'bg-green-100 text-green-800' };
    };

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50 flex flex-col">
            <AppHeader />

            <main className="flex-1 container mx-auto px-4 sm:px-6 py-6 sm:py-8">
                <div className="max-w-7xl mx-auto space-y-6">
                    {error && (
                        <div className="bg-red-50 border border-red-200 text-red-800 p-4 rounded-xl flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <AlertTriangle className="w-5 h-5" />
                                <p className="font-medium">{error}</p>
                            </div>
                            <Button variant="ghost" size="sm" onClick={handleRefresh}>
                                Try Again
                            </Button>
                        </div>
                    )}

                    <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
                        <div>
                            <div className="flex items-center gap-3">
                                <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-purple-600 rounded-xl flex items-center justify-center text-white shadow-lg">
                                    <Target className="w-6 h-6" />
                                </div>
                                <div>
                                    <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900">Dashboard</h1>
                                    <p className="text-gray-600">Recent scan activity</p>
                                </div>
                            </div>
                        </div>
                        <div className="flex flex-wrap gap-2 sm:gap-3">
                            <Button 
                                variant="outline" 
                                size="sm"
                                onClick={handleRefresh}
                                disabled={refreshing}
                                className="gap-2"
                            >
                                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                                Refresh
                            </Button>
                            <Link href="/user/settings">
                                <Button variant="outline" size="sm">Settings</Button>
                            </Link>
                            <Link href="/docs">
                                <Button variant="outline" size="sm" className="gap-2">
                                    Docs <ExternalLink className="w-3 h-3" />
                                </Button>
                            </Link>
                            <Link href="/">
                                <Button size="sm" className="gap-2 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 shadow-lg">
                                    <Plus className="w-4 h-4" /> New Scan
                                </Button>
                            </Link>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4">
                        <Card className="bg-white border-0 shadow-md hover:shadow-lg transition-all duration-300 group">
                            <CardContent className="p-3 sm:p-4 lg:p-6">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Total Scans</p>
                                        <p className="text-xl sm:text-2xl lg:text-3xl font-bold text-gray-900 mt-1">{scans.length}</p>
                                    </div>
                                    <div className="w-8 h-8 sm:w-10 sm:h-10 lg:w-12 lg:h-12 bg-blue-100 rounded-xl flex items-center justify-center text-blue-600 group-hover:scale-110 transition-transform">
                                        <Search className="w-3 h-3 sm:w-4 sm:h-4 lg:w-6 lg:h-6" />
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="bg-white border-0 shadow-md hover:shadow-lg transition-all duration-300 group">
                            <CardContent className="p-3 sm:p-4 lg:p-6">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Completed</p>
                                        <p className="text-xl sm:text-2xl lg:text-3xl font-bold text-green-600 mt-1">{completedScans.length}</p>
                                    </div>
                                    <div className="w-8 h-8 sm:w-10 sm:h-10 lg:w-12 lg:h-12 bg-green-100 rounded-xl flex items-center justify-center text-green-600 group-hover:scale-110 transition-transform">
                                        <CheckCircle className="w-3 h-3 sm:w-4 sm:h-4 lg:w-6 lg:h-6" />
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="bg-white border-0 shadow-md hover:shadow-lg transition-all duration-300 group">
                            <CardContent className="p-3 sm:p-4 lg:p-6">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">In Progress</p>
                                        <p className="text-xl sm:text-2xl lg:text-3xl font-bold text-blue-600 mt-1">{pendingScans.length}</p>
                                    </div>
                                    <div className="w-8 h-8 sm:w-10 sm:h-10 lg:w-12 lg:h-12 bg-blue-100 rounded-xl flex items-center justify-center text-blue-600 group-hover:scale-110 transition-transform">
                                        <Clock className="w-3 h-3 sm:w-4 sm:h-4 lg:w-6 lg:h-6" />
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="bg-white border-0 shadow-md hover:shadow-lg transition-all duration-300 group">
                            <CardContent className="p-3 sm:p-4 lg:p-6">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">High Risk</p>
                                        <p className="text-xl sm:text-2xl lg:text-3xl font-bold text-red-600 mt-1">{highRiskScans.length}</p>
                                    </div>
                                    <div className="w-8 h-8 sm:w-10 sm:h-10 lg:w-12 lg:h-12 bg-red-100 rounded-xl flex items-center justify-center text-red-600 group-hover:scale-110 transition-transform">
                                        <AlertTriangle className="w-3 h-3 sm:w-4 sm:h-4 lg:w-6 lg:h-6" />
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="bg-white border-0 shadow-md hover:shadow-lg transition-all duration-300 group sm:col-span-2 lg:col-span-1">
                            <CardContent className="p-3 sm:p-4 lg:p-6">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Avg Score</p>
                                        <p className={`text-xl sm:text-2xl lg:text-3xl font-bold mt-1 ${avgRiskScore > 50 ? 'text-red-600' : 'text-green-600'}`}>
                                            {avgRiskScore}
                                        </p>
                                    </div>
                                    <div className={`w-8 h-8 sm:w-10 sm:h-10 lg:w-12 lg:h-12 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform ${avgRiskScore > 50 ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'}`}>
                                        <TrendingUp className="w-3 h-3 sm:w-4 sm:h-4 lg:w-6 lg:h-6" />
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    <Card className="bg-white border-0 shadow-lg overflow-hidden">
                        <CardHeader className="border-b border-gray-100 bg-gray-50/50">
                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                                <CardTitle className="flex items-center gap-2 text-lg">
                                    <History className="w-5 h-5 text-blue-600" />
                                    Scan History
                                </CardTitle>
                                <div className="flex items-center gap-2">
                                    <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
                                        {scans.length} scans
                                    </Badge>
                                    {pendingScans.length > 0 && (
                                        <Badge className="bg-blue-600 animate-pulse">
                                            {pendingScans.length} running
                                        </Badge>
                                    )}
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent className="p-0">
                            {loading ? (
                                <div className="flex flex-col items-center justify-center py-16">
                                    <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                                    <p className="mt-4 text-gray-500">Loading your scans...</p>
                                </div>
                            ) : scans.length === 0 ? (
                                <div className="text-center py-16 px-4">
                                    <div className="w-20 h-20 bg-gradient-to-br from-blue-100 to-purple-100 rounded-2xl flex items-center justify-center mx-auto mb-6">
                                        <Zap className="w-10 h-10 text-blue-600" />
                                    </div>
                                    <h3 className="text-xl font-bold text-gray-900 mb-2">Ready to Start?</h3>
                                    <p className="text-gray-600 mb-8 max-w-md mx-auto">
                                        Run your first compliance scan and get instant insights about cookies, trackers, and regulatory risks.
                                    </p>
                                    <Link href="/">
                                        <Button size="lg" className="bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 shadow-lg">
                                            <Plus className="w-5 h-5 mr-2" /> Start Your First Scan
                                        </Button>
                                    </Link>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {/* Your Scans Section */}
                                    {yourScans.length > 0 && (
                                        <div className="px-4 pt-4 pb-2">
                                            <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                                                <User className="w-5 h-5 text-blue-600" />
                                                Your Scans ({yourScans.length})
                                            </h3>
                                            <p className="text-sm text-gray-500 mt-1">Scans of your websites and custom domains</p>
                                        </div>
                                    )}
                                    
                                    {yourScans.slice(0, 10).map((scan) => {
                                        const badge = getStatusBadge(scan);
                                        return (
                                            <div key={scan.id} className="group bg-white rounded-xl border border-gray-200 hover:border-blue-200 hover:shadow-md transition-all duration-200 p-4 sm:p-5">
                                                <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
                                                    <div className="flex items-start gap-3 min-w-0 flex-1">
                                                        <div className={`w-2 h-10 rounded-full ${getStatusColor(scan)} flex-shrink-0 mt-1`} />
                                                        <div className="min-w-0 flex-1 space-y-2">
                                                            <div className="font-semibold text-gray-900 group-hover:text-blue-600 transition-colors truncate text-sm sm:text-base">
                                                                {scan.target_url}
                                                            </div>
                                                            <div className="text-xs sm:text-sm text-gray-500 flex flex-wrap items-center gap-2 sm:gap-3">
                                                                <span className="flex items-center gap-1">
                                                                    <Clock className="w-3 h-3" />
                                                                    {new Date(scan.created_at).toLocaleDateString()}
                                                                </span>
                                                                <span className="text-gray-300 hidden sm:inline">•</span>
                                                                <span className="hidden sm:inline">{new Date(scan.created_at).toLocaleTimeString()}</span>
                                                                {scan.scan_duration && (
                                                                    <>
                                                                        <span className="text-gray-300 hidden sm:inline">•</span>
                                                                        <span className="text-blue-600 font-medium">{scan.scan_duration}s</span>
                                                                    </>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    
                                                    <div className="flex flex-col xs:flex-row items-start xs:items-center gap-2 sm:gap-3 w-full sm:w-auto mt-2 sm:mt-0">
                                                        <Badge variant={badge.variant} className={`text-xs px-2.5 py-1 font-medium ${badge.className} self-start xs:self-center`}>
                                                            {badge.text}
                                                        </Badge>
                                                        
                                                        {scan.status === 'completed' && (
                                                            <div className="flex gap-1 self-start xs:self-center">
                                                                <Link href={`/report?id=${scan.id}`}>
                                                                    <Button variant="outline" size="sm" className="h-7 sm:h-8 px-2 sm:px-3 gap-1 text-blue-600 border-blue-200 hover:bg-blue-50 text-xs sm:text-sm">
                                                                        <Eye className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                                                                        <span className="hidden xs:inline">View</span>
                                                                    </Button>
                                                                </Link>
                                                                <Button 
                                                                    variant="outline" 
                                                                    size="sm" 
                                                                    className="h-7 sm:h-8 px-2 sm:px-3 text-gray-600 border-gray-200 hover:bg-gray-50 text-xs sm:text-sm"
                                                                    onClick={() => downloadPdf(scan.id)}
                                                                >
                                                                    <Download className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                                                                </Button>
                                                            </div>
                                                        )}
                                                        
                                                        {(scan.status === 'queued' || scan.status === 'processing') && (
                                                            <Link href={`/report?id=${scan.id}`}>
                                                                <Button variant="outline" size="sm" className="h-7 sm:h-8 px-2 sm:px-3 gap-1 text-blue-600 border-blue-200 hover:bg-blue-50 text-xs sm:text-sm">
                                                                    <Eye className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                                                                    <span className="hidden xs:inline">Track</span>
                                                                </Button>
                                                            </Link>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                    
                                    {/* Demo Scans Section */}
                                    {demoScans.length > 0 && (
                                        <div className="px-4 pt-6 pb-2 border-t border-gray-100">
                                            <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                                                <Sparkles className="w-5 h-5 text-purple-600" />
                                                Demo Scans ({demoScans.length})
                                            </h3>
                                            <p className="text-sm text-gray-500 mt-1">Example scans showing Phoxsee&apos;s capabilities</p>
                                        </div>
                                    )}
                                    
                                    {demoScans.slice(0, 5).map((scan) => {
                                        const badge = getStatusBadge(scan);
                                        return (
                                            <div key={scan.id} className="group bg-white rounded-xl border border-gray-200 hover:border-purple-200 hover:shadow-md transition-all duration-200 p-4 sm:p-5">
                                                <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
                                                    <div className="flex items-start gap-3 min-w-0 flex-1">
                                                        <div className={`w-2 h-10 rounded-full ${getStatusColor(scan)} flex-shrink-0 mt-1`} />
                                                        <div className="min-w-0 flex-1 space-y-2">
                                                            <div className="font-semibold text-gray-900 group-hover:text-purple-600 transition-colors truncate text-sm sm:text-base">
                                                                {scan.target_url}
                                                            </div>
                                                            <div className="text-xs sm:text-sm text-gray-500 flex flex-wrap items-center gap-2 sm:gap-3">
                                                                <span className="flex items-center gap-1">
                                                                    <Clock className="w-3 h-3" />
                                                                    {new Date(scan.created_at).toLocaleDateString()}
                                                                </span>
                                                                <span className="text-gray-300 hidden sm:inline">•</span>
                                                                <span className="hidden sm:inline">{new Date(scan.created_at).toLocaleTimeString()}</span>
                                                                {scan.scan_duration && (
                                                                    <>
                                                                        <span className="text-gray-300 hidden sm:inline">•</span>
                                                                        <span className="text-purple-600 font-medium">{scan.scan_duration}s</span>
                                                                    </>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    
                                                    <div className="flex flex-col xs:flex-row items-start xs:items-center gap-2 sm:gap-3 w-full sm:w-auto mt-2 sm:mt-0">
                                                        <Badge variant={badge.variant} className={`text-xs px-2.5 py-1 font-medium ${badge.className} self-start xs:self-center`}>
                                                            {badge.text}
                                                        </Badge>
                                                        
                                                        {scan.status === 'completed' && (
                                                            <div className="flex gap-1 self-start xs:self-center">
                                                                <Link href={`/report?id=${scan.id}`}>
                                                                    <Button variant="outline" size="sm" className="h-7 sm:h-8 px-2 sm:px-3 gap-1 text-purple-600 border-purple-200 hover:bg-purple-50 text-xs sm:text-sm">
                                                                        <Eye className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                                                                        <span className="hidden xs:inline">View</span>
                                                                    </Button>
                                                                </Link>
                                                                <Button 
                                                                    variant="outline" 
                                                                    size="sm" 
                                                                    className="h-7 sm:h-8 px-2 sm:px-3 text-gray-600 border-gray-200 hover:bg-gray-50 text-xs sm:text-sm"
                                                                    onClick={() => downloadPdf(scan.id)}
                                                                >
                                                                    <Download className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                                                                </Button>
                                                            </div>
                                                        )}
                                                        
                                                        {(scan.status === 'queued' || scan.status === 'processing') && (
                                                            <Link href={`/report?id=${scan.id}`}>
                                                                <Button variant="outline" size="sm" className="h-7 sm:h-8 px-2 sm:px-3 gap-1 text-purple-600 border-purple-200 hover:bg-purple-50 text-xs sm:text-sm">
                                                                    <Eye className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                                                                    <span className="hidden xs:inline">Track</span>
                                                                </Button>
                                                            </Link>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                    
                                    {(yourScans.length + demoScans.length) > 10 && (
                                        <div className="p-4 text-center bg-gray-50 rounded-xl border border-gray-200">
                                            <p className="text-sm text-gray-500">Showing 10 of {scans.length} scans</p>
                                        </div>
                                    )}
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <div className="grid md:grid-cols-2 gap-6">
                        <Card className="bg-gradient-to-br from-blue-600 to-purple-700 text-white border-0 shadow-xl">
                            <CardContent className="pt-6">
                                <div className="flex items-start justify-between">
                                    <div>
                                        <h3 className="text-lg font-bold mb-2">Quick Scan</h3>
                                        <p className="text-blue-100 text-sm mb-4">Start a new compliance audit in seconds</p>
                                        <Link href="/">
                                            <Button variant="secondary" size="sm" className="shadow-md">
                                                <Plus className="w-4 h-4 mr-2" /> New Scan
                                            </Button>
                                        </Link>
                                    </div>
                                    <div className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center">
                                        <Zap className="w-8 h-8" />
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="bg-gradient-to-br from-gray-800 to-gray-900 text-white border-0 shadow-xl">
                            <CardContent className="pt-6">
                                <div className="flex items-start justify-between">
                                    <div>
                                        <h3 className="text-lg font-bold mb-2">API Access</h3>
                                        <p className="text-gray-400 text-sm mb-4">Integrate scans into your workflow</p>
                                        <Link href="/docs">
                                            <Button variant="secondary" size="sm" className="shadow-md">
                                                <ExternalLink className="w-4 h-4 mr-2" /> View Docs
                                            </Button>
                                        </Link>
                                    </div>
                                    <div className="w-16 h-16 bg-white/10 rounded-2xl flex items-center justify-center">
                                        <Search className="w-8 h-8" />
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                </div>
            </main>

            <footer className="border-t border-gray-200 bg-white/80 backdrop-blur py-4">
                <div className="container mx-auto px-6 text-center">
                    <p className="text-xs text-gray-500">
                        Phoxsee Compliance Intelligence - Results are estimates. Consult legal counsel for compliance decisions.
                    </p>
                </div>
            </footer>
        </div>
    );
}

