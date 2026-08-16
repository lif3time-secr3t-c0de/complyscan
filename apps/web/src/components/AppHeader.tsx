'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Menu, ShieldCheck, X } from 'lucide-react';
import { clearAuthSession, getAuthToken } from '@/lib/simpleAuth';

const NAV_ITEMS = [
    { href: '/', label: 'New Scan' },
    { href: '/dashboard', label: 'Dashboard' },
    { href: '/docs', label: 'Docs' },
    { href: '/pricing', label: 'Pricing' },
];

export default function AppHeader() {
    const [open, setOpen] = useState(false);
    const [isAuthed, setIsAuthed] = useState(false);
    const pathname = usePathname();
    const router = useRouter();

    useEffect(() => {
        const syncAuth = () => {
            setIsAuthed(Boolean(getAuthToken()));
        };

        syncAuth();
        window.addEventListener('storage', syncAuth);
        window.addEventListener('phoxsee-auth-changed', syncAuth);
        return () => {
            window.removeEventListener('storage', syncAuth);
            window.removeEventListener('phoxsee-auth-changed', syncAuth);
        };
    }, []);

    const onLogout = () => {
        clearAuthSession();
        setOpen(false);
        router.push('/login');
    };

    return (
        <header className="sticky top-0 z-50 border-b border-border/40 bg-background/85 backdrop-blur-xl">
            <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-4 sm:px-6">
                <Link href="/" className="flex items-center gap-2">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
                        <ShieldCheck className="h-5 w-5" />
                    </span>
                    <span className="text-lg font-semibold tracking-tight">Phoxsee</span>
                </Link>

                <nav className="hidden items-center gap-1 md:flex">
                    {NAV_ITEMS.map((item) => {
                        const active = pathname === item.href;
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                className={`rounded-lg px-3 py-2 text-sm transition ${
                                    active
                                        ? 'bg-primary text-primary-foreground'
                                        : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                                }`}
                            >
                                {item.label}
                            </Link>
                        );
                    })}
                </nav>

                <div className="hidden items-center gap-2 md:flex">
                    <Link href="/">
                        <Button size="sm">Run Scan</Button>
                    </Link>
                    {isAuthed ? (
                        <>
                            <Link href="/dashboard">
                                <Button variant="outline" size="sm">
                                    Dashboard
                                </Button>
                            </Link>
                            <Button variant="ghost" size="sm" onClick={onLogout}>
                                Logout
                            </Button>
                        </>
                    ) : (
                        <Link href="/login">
                            <Button variant="outline" size="sm">
                                Login
                            </Button>
                        </Link>
                    )}
                </div>

                <Button
                    variant="ghost"
                    size="icon"
                    className="md:hidden"
                    aria-label="Toggle menu"
                    onClick={() => setOpen((value) => !value)}
                >
                    {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                </Button>
            </div>

            {open && (
                <div className="border-t border-border bg-background/95 p-3 md:hidden">
                    <div className="mx-auto flex w-full max-w-7xl flex-col gap-2">
                        {NAV_ITEMS.map((item) => {
                            const active = pathname === item.href;
                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    onClick={() => setOpen(false)}
                                    className={`rounded-lg px-3 py-2 text-sm ${
                                        active ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'
                                    }`}
                                >
                                    {item.label}
                                </Link>
                            );
                        })}
                        {isAuthed ? (
                            <button
                                type="button"
                                onClick={onLogout}
                                className="rounded-lg px-3 py-2 text-left text-sm hover:bg-muted"
                            >
                                Logout
                            </button>
                        ) : (
                            <Link
                                href="/login"
                                onClick={() => setOpen(false)}
                                className={`rounded-lg px-3 py-2 text-sm ${
                                    pathname === '/login' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'
                                }`}
                            >
                                Login
                            </Link>
                        )}
                    </div>
                </div>
            )}
        </header>
    );
}
