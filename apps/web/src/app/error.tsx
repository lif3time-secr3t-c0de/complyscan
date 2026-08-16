'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import AppHeader from '@/components/AppHeader';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

export default function Error({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    useEffect(() => {
        // Log error to monitoring service
        console.error('Application error:', error);
    }, [error]);

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-50 to-red-50">
            <AppHeader />
            
            <main className="container mx-auto px-6 py-24">
                <div className="text-center max-w-2xl mx-auto">
                    <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center text-red-600 mx-auto mb-8">
                        <AlertTriangle className="w-10 h-10" />
                    </div>
                    
                    <h1 className="text-4xl font-bold text-gray-900 mb-4">Something went wrong</h1>
                    <p className="text-gray-600 mb-8">
                        We&apos;re sorry, but something unexpected happened. Our team has been notified.
                    </p>
                    
                    {process.env.NODE_ENV === 'development' && (
                        <div className="mb-8 p-4 bg-red-50 border border-red-200 rounded-lg text-left">
                            <p className="text-sm font-mono text-red-800">
                                Error: {error.message}
                            </p>
                            {error.digest && (
                                <p className="text-xs text-red-600 mt-2">
                                    Digest: {error.digest}
                                </p>
                            )}
                        </div>
                    )}
                    
                    <div className="flex flex-col sm:flex-row gap-4 justify-center">
                        <Button onClick={() => reset()} className="gap-2">
                            <RefreshCw className="w-4 h-4" />
                            Try Again
                        </Button>
                        <Link href="/">
                            <Button variant="outline" className="gap-2">
                                <Home className="w-4 h-4" />
                                Back to Home
                            </Button>
                        </Link>
                    </div>
                </div>
            </main>
        </div>
    );
}

