'use client';

import { useState, useEffect, ChangeEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ShieldCheck, Settings, Users, Database, Globe, Zap, Bell, Lock, Palette } from 'lucide-react';
import AppHeader from '@/components/AppHeader';
import { getAuthToken } from '@/lib/simpleAuth';

export default function AdminSettingsPage() {
    const router = useRouter();
    const [activeTab, setActiveTab] = useState('general');
    const [loading, setLoading] = useState(false);
    const [saved, setSaved] = useState(false);

    // General Settings
    const [siteName, setSiteName] = useState('Phoxsee');
    const [siteDescription, setSiteDescription] = useState('Smart Pattern Recognition for Compliance');
    const [maxScans, setMaxScans] = useState('3');
    const [browserTimeout, setBrowserTimeout] = useState('60000');
    const [maintenanceMode, setMaintenanceMode] = useState(false);

    // Security Settings
    const [accessWindow, setAccessWindow] = useState('7d');
    const [requireEmailVerification, setRequireEmailVerification] = useState(false);
    const [sessionTimeout, setSessionTimeout] = useState('24h');
    const [maxAccessAttempts, setMaxAccessAttempts] = useState('5');

    // Database Settings
    const [backupEnabled, setBackupEnabled] = useState(true);
    const [backupFrequency, setBackupFrequency] = useState('daily');
    const [retentionDays, setRetentionDays] = useState('90');
    const [autoCleanup, setAutoCleanup] = useState(true);

    // Notification Settings
    const [emailNotifications, setEmailNotifications] = useState(true);
    const [scanCompleteAlerts, setScanCompleteAlerts] = useState(true);
    const [securityAlerts, setSecurityAlerts] = useState(true);
    const [systemAlerts, setSystemAlerts] = useState(true);

    // Appearance Settings
    const [primaryColor, setPrimaryColor] = useState('#3b82f6');
    const [darkMode, setDarkMode] = useState(false);
    const [compactMode, setCompactMode] = useState(false);
    const [showBranding, setShowBranding] = useState(true);

    const handleSave = async () => {
        setLoading(true);
        // Simulate API call
        await new Promise(resolve => setTimeout(resolve, 1000));
        setSaved(true);
        setLoading(false);
        setTimeout(() => setSaved(false), 3000);
    };

    useEffect(() => {
        if (!getAuthToken()) {
            router.replace('/login?next=/admin/settings');
        }
    }, [router]);

    return (
        <div className="min-h-screen bg-gray-50">
            <AppHeader />
            
            <main className="container mx-auto px-6 py-8">
                <div className="max-w-6xl mx-auto">
                    {/* Header */}
                    <div className="mb-8">
                        <h1 className="text-3xl font-bold text-gray-900 mb-2">System Settings</h1>
                        <p className="text-gray-600">Configure your Phoxsee instance</p>
                    </div>

                    {saved && (
                        <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-lg">
                            <p className="text-green-800 font-medium">✅ Settings saved successfully</p>
                        </div>
                    )}

                    <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
                        <TabsList className="grid w-full grid-cols-6">
                            <TabsTrigger value="general" className="flex items-center gap-2">
                                <Settings className="w-4 h-4" />
                                General
                            </TabsTrigger>
                            <TabsTrigger value="security" className="flex items-center gap-2">
                                <Lock className="w-4 h-4" />
                                Security
                            </TabsTrigger>
                            <TabsTrigger value="database" className="flex items-center gap-2">
                                <Database className="w-4 h-4" />
                                Database
                            </TabsTrigger>
                            <TabsTrigger value="notifications" className="flex items-center gap-2">
                                <Bell className="w-4 h-4" />
                                Notifications
                            </TabsTrigger>
                            <TabsTrigger value="appearance" className="flex items-center gap-2">
                                <Palette className="w-4 h-4" />
                                Appearance
                            </TabsTrigger>
                            <TabsTrigger value="advanced" className="flex items-center gap-2">
                                <Zap className="w-4 h-4" />
                                Advanced
                            </TabsTrigger>
                        </TabsList>

                        {/* General Settings */}
                        <TabsContent value="general">
                            <Card>
                                <CardHeader>
                                    <CardTitle>General Configuration</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-6">
                                    <div className="grid md:grid-cols-2 gap-6">
                                        <div>
                                            <Label htmlFor="siteName">Site Name</Label>
                                            <Input
                                                id="siteName"
                                                value={siteName}
                                                onChange={(e: ChangeEvent<HTMLInputElement>) => setSiteName(e.target.value)}
                                                placeholder="Phoxsee"
                                            />
                                        </div>
                                        <div>
                                            <Label htmlFor="siteDescription">Site Description</Label>
                                            <Input
                                                id="siteDescription"
                                                value={siteDescription}
                                                onChange={(e: ChangeEvent<HTMLInputElement>) => setSiteDescription(e.target.value)}
                                                placeholder="Smart Pattern Recognition for Compliance"
                                            />
                                        </div>
                                    </div>

                                    <div className="grid md:grid-cols-2 gap-6">
                                        <div>
                                            <Label htmlFor="maxScans">Max Concurrent Scans</Label>
                                            <Input
                                                id="maxScans"
                                                type="number"
                                                value={maxScans}
                                                onChange={(e: ChangeEvent<HTMLInputElement>) => setMaxScans(e.target.value)}
                                                placeholder="3"
                                            />
                                        </div>
                                        <div>
                                            <Label htmlFor="browserTimeout">Browser Timeout (ms)</Label>
                                            <Input
                                                id="browserTimeout"
                                                type="number"
                                                value={browserTimeout}
                                                onChange={(e: ChangeEvent<HTMLInputElement>) => setBrowserTimeout(e.target.value)}
                                                placeholder="60000"
                                            />
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between">
                                        <div>
                                            <Label>Maintenance Mode</Label>
                                            <p className="text-sm text-gray-500">Temporarily disable scanning for all users</p>
                                        </div>
                                        <Switch
                                            checked={maintenanceMode}
                                            onCheckedChange={setMaintenanceMode}
                                        />
                                    </div>
                                </CardContent>
                            </Card>
                        </TabsContent>

                        {/* Security Settings */}
                        <TabsContent value="security">
                            <Card>
                                <CardHeader>
                                    <CardTitle>Security Configuration</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-6">
                                    <div className="grid md:grid-cols-2 gap-6">
                                        <div>
                                            <Label htmlFor="accessWindow">Access Window</Label>
                                            <Select value={accessWindow} onValueChange={setAccessWindow}>
                                                <SelectTrigger>
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="1h">1 Hour</SelectItem>
                                                    <SelectItem value="24h">24 Hours</SelectItem>
                                                    <SelectItem value="7d">7 Days</SelectItem>
                                                    <SelectItem value="30d">30 Days</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div>
                                            <Label htmlFor="sessionTimeout">Session Timeout</Label>
                                            <Select value={sessionTimeout} onValueChange={setSessionTimeout}>
                                                <SelectTrigger>
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="1h">1 Hour</SelectItem>
                                                    <SelectItem value="24h">24 Hours</SelectItem>
                                                    <SelectItem value="7d">7 Days</SelectItem>
                                                    <SelectItem value="30d">30 Days</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </div>

                                    <div>
                                        <Label htmlFor="maxAccessAttempts">Max Access Attempts</Label>
                                        <Input
                                            id="maxAccessAttempts"
                                            type="number"
                                            value={maxAccessAttempts}
                                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setMaxAccessAttempts(e.target.value)}
                                            placeholder="5"
                                        />
                                    </div>

                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <Label>Require Email Verification</Label>
                                                <p className="text-sm text-gray-500">Users must verify email before scanning</p>
                                            </div>
                                            <Switch
                                                checked={requireEmailVerification}
                                                onCheckedChange={setRequireEmailVerification}
                                            />
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        </TabsContent>

                        {/* Database Settings */}
                        <TabsContent value="database">
                            <Card>
                                <CardHeader>
                                    <CardTitle>Database Configuration</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-6">
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <Label>Enable Automatic Backups</Label>
                                                <p className="text-sm text-gray-500">Create regular database backups</p>
                                            </div>
                                            <Switch
                                                checked={backupEnabled}
                                                onCheckedChange={setBackupEnabled}
                                            />
                                        </div>

                                        {backupEnabled && (
                                            <div>
                                                <Label htmlFor="backupFrequency">Backup Frequency</Label>
                                                <Select value={backupFrequency} onValueChange={setBackupFrequency}>
                                                    <SelectTrigger>
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="hourly">Hourly</SelectItem>
                                                        <SelectItem value="daily">Daily</SelectItem>
                                                        <SelectItem value="weekly">Weekly</SelectItem>
                                                        <SelectItem value="monthly">Monthly</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                        )}
                                    </div>

                                    <div className="grid md:grid-cols-2 gap-6">
                                        <div>
                                            <Label htmlFor="retentionDays">Data Retention (days)</Label>
                                            <Input
                                                id="retentionDays"
                                                type="number"
                                                value={retentionDays}
                                                onChange={(e: ChangeEvent<HTMLInputElement>) => setRetentionDays(e.target.value)}
                                                placeholder="90"
                                            />
                                        </div>
                                        <div className="flex items-center justify-center">
                                            <div className="flex items-center space-x-2">
                                                <Switch
                                                    checked={autoCleanup}
                                                    onCheckedChange={setAutoCleanup}
                                                />
                                                <Label>Auto Cleanup Old Data</Label>
                                            </div>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        </TabsContent>

                        {/* Notifications */}
                        <TabsContent value="notifications">
                            <Card>
                                <CardHeader>
                                    <CardTitle>Notification Settings</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-6">
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <Label>Email Notifications</Label>
                                                <p className="text-sm text-gray-500">Enable email notifications</p>
                                            </div>
                                            <Switch
                                                checked={emailNotifications}
                                                onCheckedChange={setEmailNotifications}
                                            />
                                        </div>

                                        <div className="flex items-center justify-between">
                                            <div>
                                                <Label>Scan Completion Alerts</Label>
                                                <p className="text-sm text-gray-500">Notify when scans complete</p>
                                            </div>
                                            <Switch
                                                checked={scanCompleteAlerts}
                                                onCheckedChange={setScanCompleteAlerts}
                                            />
                                        </div>

                                        <div className="flex items-center justify-between">
                                            <div>
                                                <Label>Security Alerts</Label>
                                                <p className="text-sm text-gray-500">Alert on security events</p>
                                            </div>
                                            <Switch
                                                checked={securityAlerts}
                                                onCheckedChange={setSecurityAlerts}
                                            />
                                        </div>

                                        <div className="flex items-center justify-between">
                                            <div>
                                                <Label>System Alerts</Label>
                                                <p className="text-sm text-gray-500">System health and maintenance alerts</p>
                                            </div>
                                            <Switch
                                                checked={systemAlerts}
                                                onCheckedChange={setSystemAlerts}
                                            />
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        </TabsContent>

                        {/* Appearance */}
                        <TabsContent value="appearance">
                            <Card>
                                <CardHeader>
                                    <CardTitle>Appearance Settings</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-6">
                                    <div className="grid md:grid-cols-2 gap-6">
                                        <div>
                                            <Label htmlFor="primaryColor">Primary Color</Label>
                                            <Input
                                                id="primaryColor"
                                                type="color"
                                                value={primaryColor}
                                                onChange={(e: ChangeEvent<HTMLInputElement>) => setPrimaryColor(e.target.value)}
                                                className="h-10"
                                            />
                                        </div>
                                        <div className="space-y-4">
                                            <div className="flex items-center space-x-2">
                                                <Switch
                                                    checked={darkMode}
                                                    onCheckedChange={setDarkMode}
                                                />
                                                <Label>Dark Mode</Label>
                                            </div>
                                            <div className="flex items-center space-x-2">
                                                <Switch
                                                    checked={compactMode}
                                                    onCheckedChange={setCompactMode}
                                                />
                                                <Label>Compact Mode</Label>
                                            </div>
                                            <div className="flex items-center space-x-2">
                                                <Switch
                                                    checked={showBranding}
                                                    onCheckedChange={setShowBranding}
                                                />
                                                <Label>Show Branding</Label>
                                            </div>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        </TabsContent>

                        {/* Advanced */}
                        <TabsContent value="advanced">
                            <Card>
                                <CardHeader>
                                    <CardTitle>Advanced Settings</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-6">
                                    <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                                        <p className="text-yellow-800 font-medium">⚠️ Advanced Settings</p>
                                        <p className="text-yellow-700 text-sm mt-1">
                                            These settings require technical knowledge. Incorrect configuration may affect system stability.
                                        </p>
                                    </div>

                                    <div className="space-y-4">
                                        <div>
                                            <Label>Training Data Management</Label>
                                            <div className="mt-2 space-y-2">
                                                <Button variant="outline" size="sm">Export Training Data</Button>
                                                <Button variant="outline" size="sm" className="ml-2">Import Training Data</Button>
                                                <Button variant="destructive" size="sm" className="ml-2">Reset Training Data</Button>
                                            </div>
                                        </div>

                                        <div>
                                            <Label>System Diagnostics</Label>
                                            <div className="mt-2 space-y-2">
                                                <Button variant="outline" size="sm">Run Health Check</Button>
                                                <Button variant="outline" size="sm" className="ml-2">View System Logs</Button>
                                                <Button variant="outline" size="sm" className="ml-2">Performance Metrics</Button>
                                            </div>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        </TabsContent>
                    </Tabs>

                    {/* Save Button */}
                    <div className="mt-8 flex justify-end">
                        <Button
                            onClick={handleSave}
                            disabled={loading}
                            className="px-8"
                        >
                            {loading ? 'Saving...' : 'Save Changes'}
                        </Button>
                    </div>
                </div>
            </main>
        </div>
    );
}

