import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Check } from 'lucide-react';
import AppHeader from '@/components/AppHeader';

export default function PricingPage() {
    return (
        <div className="min-h-screen bg-background">
            <AppHeader />
            <main className="container mx-auto px-6 py-24">
                <div className="text-center mb-16">
                    <Badge className="mb-4 px-4 py-1.5 text-sm font-medium border-primary/20 bg-primary/5 text-primary rounded-full">
                        Pricing Plans
                    </Badge>
                    <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight mb-6">
                        Simple, transparent pricing
                    </h1>
                    <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
                        Choose the plan that fits your compliance needs. All plans include our core scanning engine.
                    </p>
                </div>

                <div className="grid md:grid-cols-3 gap-8 max-w-6xl mx-auto">
                    {/* Starter */}
                    <Card className="relative border-border/50 shadow-sm hover:shadow-lg transition-shadow">
                        <CardHeader className="text-center pb-8">
                            <CardTitle className="text-2xl font-bold">Starter</CardTitle>
                            <div className="text-4xl font-bold">$0<span className="text-lg font-normal text-muted-foreground">/month</span></div>
                            <p className="text-sm text-muted-foreground">Perfect for small websites</p>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            <ul className="space-y-3">
                                <li className="flex items-center gap-3">
                                    <Check className="w-5 h-5 text-green-500" />
                                    <span>5 scans per month</span>
                                </li>
                                <li className="flex items-center gap-3">
                                    <Check className="w-5 h-5 text-green-500" />
                                    <span>Basic compliance report</span>
                                </li>
                                <li className="flex items-center gap-3">
                                    <Check className="w-5 h-5 text-green-500" />
                                    <span>Email support</span>
                                </li>
                            </ul>
                            <Link href="/">
                                <Button className="w-full" variant="outline">Get Started</Button>
                            </Link>
                        </CardContent>
                    </Card>

                    {/* Pro */}
                    <Card className="relative border-primary border-2 shadow-lg hover:shadow-xl transition-shadow">
                        <div className="absolute -top-4 left-1/2 -translate-x-1/2">
                            <Badge className="px-4 py-1 bg-primary text-primary-foreground font-semibold">
                                Most Popular
                            </Badge>
                        </div>
                        <CardHeader className="text-center pb-8">
                            <CardTitle className="text-2xl font-bold">Pro</CardTitle>
                            <div className="text-4xl font-bold">$99<span className="text-lg font-normal text-muted-foreground">/month</span></div>
                            <p className="text-sm text-muted-foreground">For growing businesses</p>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            <ul className="space-y-3">
                                <li className="flex items-center gap-3">
                                    <Check className="w-5 h-5 text-green-500" />
                                    <span>Unlimited scans</span>
                                </li>
                                <li className="flex items-center gap-3">
                                    <Check className="w-5 h-5 text-green-500" />
                                    <span>Advanced analytics</span>
                                </li>
                                <li className="flex items-center gap-3">
                                    <Check className="w-5 h-5 text-green-500" />
                                    <span>Priority support</span>
                                </li>
                                <li className="flex items-center gap-3">
                                    <Check className="w-5 h-5 text-green-500" />
                                    <span>API access</span>
                                </li>
                                <li className="flex items-center gap-3">
                                    <Check className="w-5 h-5 text-green-500" />
                                    <span>Custom reports</span>
                                </li>
                            </ul>
                            <Link href="/">
                                <Button className="w-full shadow-lg">Start Free Trial</Button>
                            </Link>
                        </CardContent>
                    </Card>

                    {/* Enterprise */}
                    <Card className="relative border-border/50 shadow-sm hover:shadow-lg transition-shadow">
                        <CardHeader className="text-center pb-8">
                            <CardTitle className="text-2xl font-bold">Enterprise</CardTitle>
                            <div className="text-4xl font-bold">Custom</div>
                            <p className="text-sm text-muted-foreground">For large organizations</p>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            <ul className="space-y-3">
                                <li className="flex items-center gap-3">
                                    <Check className="w-5 h-5 text-green-500" />
                                    <span>Everything in Pro</span>
                                </li>
                                <li className="flex items-center gap-3">
                                    <Check className="w-5 h-5 text-green-500" />
                                    <span>Dedicated support</span>
                                </li>
                                <li className="flex items-center gap-3">
                                    <Check className="w-5 h-5 text-green-500" />
                                    <span>SLA guarantee</span>
                                </li>
                                <li className="flex items-center gap-3">
                                    <Check className="w-5 h-5 text-green-500" />
                                    <span>Custom integrations</span>
                                </li>
                                <li className="flex items-center gap-3">
                                    <Check className="w-5 h-5 text-green-500" />
                                    <span>On-premise option</span>
                                </li>
                            </ul>
                            <Link href="/">
                                <Button className="w-full" variant="outline">Contact Sales</Button>
                            </Link>
                        </CardContent>
                    </Card>
                </div>

                <div className="mt-20 text-center">
                    <h2 className="text-2xl font-bold mb-4">30-day money-back guarantee</h2>
                    <p className="text-muted-foreground max-w-2xl mx-auto">
                        Not satisfied? Get a full refund within 30 days, no questions asked.
                    </p>
                </div>
            </main>
        </div>
    );
}

