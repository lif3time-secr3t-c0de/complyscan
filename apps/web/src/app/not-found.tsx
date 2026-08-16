'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import AppHeader from '@/components/AppHeader';
import { AlertCircle, Home, Search } from 'lucide-react';

export default function NotFound() {
    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50">
            <AppHeader />
            
            <main className="container mx-auto px-6 py-24">
                <div className="text-center max-w-2xl mx-auto">
                    <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center text-red-600 mx-auto mb-8">
                        <AlertCircle className="w-10 h-10" />
                    </div>
                    
                    <h1 className="text-6xl font-bold text-gray-900 mb-4">404</h1>
                    <h2 className="text-2xl font-semibold text-gray-700 mb-4">Page Not Found</h2>
                    <p className="text-gray-600 mb-8">
                        The page you&apos;re looking for doesn&apos;t exist or has been moved.
                    </p>
                    
                    <div className="flex flex-col sm:flex-row gap-4 justify-center">
                        <Link href="/">
                            <Button className="gap-2">
                                <Home className="w-4 h-4" />
                                Back to Home
                            </Button>
                        </Link>
                        <Link href="/dashboard">
                            <Button variant="outline" className="gap-2">
                                <Search className="w-4 h-4" />
                                Dashboard
                            </Button>
                        </Link>
                    </div>
                </div>
            </main>
        </div>
    );
}

