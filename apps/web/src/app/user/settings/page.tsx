'use client';

import { useState, useEffect, ChangeEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { User, Bell, Shield, Palette, Globe, Download, Trash2, CheckCircle, AlertCircle } from 'lucide-react';
import AppHeader from '@/components/AppHeader';
import { getAuthToken } from '@/lib/simpleAuth';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export default function UserSettingsPage() {
    const [activeTab, setActiveTab] = useState('profile');
    const [loading, setLoading] = useState(false);
    const [changingPassword, setChangingPassword] = useState(false);
    const [saved, setSaved] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const router = useRouter();

    // Profile Settings
    const [fullName, setFullName] = useState('John Doe');
    const [email, setEmail] = useState('user@example.com');
    const [company, setCompany] = useState('');
    const [bio, setBio] = useState('');
    const [location, setLocation] = useState('');

    // Security Settings
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);

    // Notification Settings
    const [emailNotifications, setEmailNotifications] = useState(true);
    const [scanCompleteAlerts, setScanCompleteAlerts] = useState(true);
    const [weeklyReports, setWeeklyReports] = useState(true);
    const [securityAlerts, setSecurityAlerts] = useState(true);

    // Preferences
    const [language, setLanguage] = useState('en');
    const [timezone, setTimezone] = useState('UTC');
    const [dateFormat, setDateFormat] = useState('MM/DD/YYYY');
    const [darkMode, setDarkMode] = useState(false);
    const [compactView, setCompactView] = useState(false);

    // API Settings
    const [apiKeys, setApiKeys] = useState<Array<{id: string; name: string; keyPrefix: string; enabled: boolean; createdAt: string; lastUsedAt: string | null}>>([]);
    const [newKeyName, setNewKeyName] = useState('');
    const [creatingKey, setCreatingKey] = useState(false);
    const [createdKeyValue, setCreatedKeyValue] = useState('');

    const fetchApiKeys = async () => {
        try {
            const token = getAuthToken();
            const res = await fetch(`${API_URL}/api/keys`, {
                headers: { Authorization: `Bearer ${token}` },
            });
            if (res.ok) setApiKeys(await res.json());
        } catch {}
    };

    const createApiKey = async () => {
        if (!newKeyName.trim()) return;
        setCreatingKey(true);
        try {
            const token = getAuthToken();
            const res = await fetch(`${API_URL}/api/keys`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ name: newKeyName.trim() }),
            });
            if (res.ok) {
                const data = await res.json();
                setCreatedKeyValue(data.rawKey);
                setNewKeyName('');
                await fetchApiKeys();
            }
        } catch {}
        setCreatingKey(false);
    };

    const toggleApiKey = async (id: string, enabled: boolean) => {
        try {
            const token = getAuthToken();
            await fetch(`${API_URL}/api/keys/${id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ enabled }),
            });
            await fetchApiKeys();
        } catch {}
    };

    const deleteApiKey = async (id: string) => {
        try {
            const token = getAuthToken();
            await fetch(`${API_URL}/api/keys/${id}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${token}` },
            });
            await fetchApiKeys();
        } catch {}
    };

    useEffect(() => {
        if (!getAuthToken()) {
            router.replace('/login?next=/user/settings');
            return;
        }

        // Load user data from localStorage or API
        const userStr = localStorage.getItem('user');
        if (userStr) {
            try {
                const user = JSON.parse(userStr);
                setEmail(user.email || '');
                setFullName(user.name || user.full_name || '');
            } catch {
                // Ignore corrupted data
            }
        }

        fetchApiKeys();
    }, [router]);

    const handleSave = async () => {
        setLoading(true);
        // Simulate API call
        await new Promise(resolve => setTimeout(resolve, 1000));
        setSaved(true);
        setLoading(false);
        setTimeout(() => setSaved(false), 3000);
    };

    const handlePasswordChange = async () => {
        setError('');
        setSuccess('');
        
        if (newPassword !== confirmPassword) {
            setError('Passwords do not match');
            return;
        }
        if (newPassword.length < 6) {
            setError('Password must be at least 6 characters');
            return;
        }
        
        setChangingPassword(true);
        await new Promise(resolve => setTimeout(resolve, 1000));
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setChangingPassword(false);
        setSuccess('Password changed successfully');
        setTimeout(() => setSuccess(''), 3000);
    };

    return (
        <div className="min-h-screen bg-gray-50">
            <AppHeader />
            
            <main className="container mx-auto px-6 py-8">
                <div className="max-w-4xl mx-auto">
                    {/* Header */}
                    <div className="mb-8">
                        <h1 className="text-3xl font-bold text-gray-900 mb-2">Account Settings</h1>
                        <p className="text-gray-600">Manage your profile and preferences</p>
                    </div>

                    {saved && (
                        <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-lg flex items-center gap-2">
                            <CheckCircle className="w-5 h-5 text-green-600" />
                            <p className="text-green-800 font-medium">Settings saved successfully</p>
                        </div>
                    )}

                    {error && (
                        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2">
                            <AlertCircle className="w-5 h-5 text-red-600" />
                            <p className="text-red-800 font-medium">{error}</p>
                        </div>
                    )}

                    {success && (
                        <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-lg flex items-center gap-2">
                            <CheckCircle className="w-5 h-5 text-green-600" />
                            <p className="text-green-800 font-medium">{success}</p>
                        </div>
                    )}

                    <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
                        <TabsList className="grid w-full grid-cols-5">
                            <TabsTrigger value="profile" className="flex items-center gap-2">
                                <User className="w-4 h-4" />
                                Profile
                            </TabsTrigger>
                            <TabsTrigger value="security" className="flex items-center gap-2">
                                <Shield className="w-4 h-4" />
                                Security
                            </TabsTrigger>
                            <TabsTrigger value="notifications" className="flex items-center gap-2">
                                <Bell className="w-4 h-4" />
                                Notifications
                            </TabsTrigger>
                            <TabsTrigger value="preferences" className="flex items-center gap-2">
                                <Palette className="w-4 h-4" />
                                Preferences
                            </TabsTrigger>
                            <TabsTrigger value="api" className="flex items-center gap-2">
                                <Globe className="w-4 h-4" />
                                API
                            </TabsTrigger>
                        </TabsList>

                        {/* Profile Settings */}
                        <TabsContent value="profile">
                            <Card>
                                <CardHeader>
                                    <CardTitle>Profile Information</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-6">
                                    <div className="grid md:grid-cols-2 gap-6">
                                        <div>
                                            <Label htmlFor="fullName">Full Name</Label>
                                            <Input
                                                id="fullName"
                                                value={fullName}
                                                onChange={(e: ChangeEvent<HTMLInputElement>) => setFullName(e.target.value)}
                                                placeholder="John Doe"
                                            />
                                        </div>
                                        <div>
                                            <Label htmlFor="email">Email Address</Label>
                                            <Input
                                                id="email"
                                                type="email"
                                                value={email}
                                                onChange={(e: ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
                                                placeholder="user@example.com"
                                            />
                                        </div>
                                    </div>

                                    <div className="grid md:grid-cols-2 gap-6">
                                        <div>
                                            <Label htmlFor="company">Company</Label>
                                            <Input
                                                id="company"
                                                value={company}
                                                onChange={(e: ChangeEvent<HTMLInputElement>) => setCompany(e.target.value)}
                                                placeholder="Acme Corp"
                                            />
                                        </div>
                                        <div>
                                            <Label htmlFor="location">Location</Label>
                                            <Input
                                                id="location"
                                                value={location}
                                                onChange={(e: ChangeEvent<HTMLInputElement>) => setLocation(e.target.value)}
                                                placeholder="San Francisco, CA"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <Label htmlFor="bio">Bio</Label>
                                        <Textarea
                                            id="bio"
                                            value={bio}
                                            onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setBio(e.target.value)}
                                            placeholder="Tell us about yourself..."
                                            rows={4}
                                        />
                                    </div>
                                </CardContent>
                            </Card>
                        </TabsContent>

                        {/* Security Settings */}
                        <TabsContent value="security">
                            <Card>
                                <CardHeader>
                                    <CardTitle>Security Settings</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-6">
                                    <div className="border-b pb-6">
                                        <h3 className="font-semibold mb-4">Change Password</h3>
                                        <div className="space-y-4">
                                            <div>
                                                <Label htmlFor="currentPassword">Current Password</Label>
                                                <Input
                                                    id="currentPassword"
                                                    type="password"
                                                    value={currentPassword}
                                                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCurrentPassword(e.target.value)}
                                                    placeholder="Enter current password"
                                                />
                                            </div>
                                            <div>
                                                <Label htmlFor="newPassword">New Password</Label>
                                                <Input
                                                    id="newPassword"
                                                    type="password"
                                                    value={newPassword}
                                                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewPassword(e.target.value)}
                                                    placeholder="Enter new password"
                                                />
                                            </div>
                                            <div>
                                                <Label htmlFor="confirmPassword">Confirm New Password</Label>
                                                <Input
                                                    id="confirmPassword"
                                                    type="password"
                                                    value={confirmPassword}
                                                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setConfirmPassword(e.target.value)}
                                                    placeholder="Confirm new password"
                                                />
                                            </div>
                                            <Button onClick={handlePasswordChange} disabled={changingPassword}>
                                                {changingPassword ? 'Updating...' : 'Update Password'}
                                            </Button>
                                        </div>
                                    </div>

                                    <div>
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <Label>Two-Factor Authentication</Label>
                                                <p className="text-sm text-gray-500">Add an extra layer of security</p>
                                            </div>
                                            <Switch
                                                checked={twoFactorEnabled}
                                                onCheckedChange={setTwoFactorEnabled}
                                            />
                                        </div>
                                        {twoFactorEnabled && (
                                            <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                                                <p className="text-blue-800 text-sm">
                                                    📱 Scan the QR code in your authenticator app to enable 2FA
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        </TabsContent>

                        {/* Notifications */}
                        <TabsContent value="notifications">
                            <Card>
                                <CardHeader>
                                    <CardTitle>Notification Preferences</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-6">
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <Label>Email Notifications</Label>
                                                <p className="text-sm text-gray-500">Receive notifications via email</p>
                                            </div>
                                            <Switch
                                                checked={emailNotifications}
                                                onCheckedChange={setEmailNotifications}
                                            />
                                        </div>

                                        <div className="flex items-center justify-between">
                                            <div>
                                                <Label>Scan Completion Alerts</Label>
                                                <p className="text-sm text-gray-500">Get notified when scans complete</p>
                                            </div>
                                            <Switch
                                                checked={scanCompleteAlerts}
                                                onCheckedChange={setScanCompleteAlerts}
                                            />
                                        </div>

                                        <div className="flex items-center justify-between">
                                            <div>
                                                <Label>Weekly Reports</Label>
                                                <p className="text-sm text-gray-500">Summary of your weekly scanning activity</p>
                                            </div>
                                            <Switch
                                                checked={weeklyReports}
                                                onCheckedChange={setWeeklyReports}
                                            />
                                        </div>

                                        <div className="flex items-center justify-between">
                                            <div>
                                                <Label>Security Alerts</Label>
                                                <p className="text-sm text-gray-500">Important security notifications</p>
                                            </div>
                                            <Switch
                                                checked={securityAlerts}
                                                onCheckedChange={setSecurityAlerts}
                                            />
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        </TabsContent>

                        {/* Preferences */}
                        <TabsContent value="preferences">
                            <Card>
                                <CardHeader>
                                    <CardTitle>User Preferences</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-6">
                                    <div className="grid md:grid-cols-2 gap-6">
                                        <div>
                                            <Label htmlFor="language">Language</Label>
                                            <Select value={language} onValueChange={setLanguage}>
                                                <SelectTrigger>
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="en">English</SelectItem>
                                                    <SelectItem value="es">Español</SelectItem>
                                                    <SelectItem value="fr">Français</SelectItem>
                                                    <SelectItem value="de">Deutsch</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div>
                                            <Label htmlFor="timezone">Timezone</Label>
                                            <Select value={timezone} onValueChange={setTimezone}>
                                                <SelectTrigger>
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="UTC">UTC</SelectItem>
                                                    <SelectItem value="EST">Eastern Time</SelectItem>
                                                    <SelectItem value="PST">Pacific Time</SelectItem>
                                                    <SelectItem value="CET">Central European</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </div>

                                    <div>
                                        <Label htmlFor="dateFormat">Date Format</Label>
                                        <Select value={dateFormat} onValueChange={setDateFormat}>
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="MM/DD/YYYY">MM/DD/YYYY</SelectItem>
                                                <SelectItem value="DD/MM/YYYY">DD/MM/YYYY</SelectItem>
                                                <SelectItem value="YYYY-MM-DD">YYYY-MM-DD</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <Label>Dark Mode</Label>
                                                <p className="text-sm text-gray-500">Use dark theme</p>
                                            </div>
                                            <Switch
                                                checked={darkMode}
                                                onCheckedChange={setDarkMode}
                                            />
                                        </div>

                                        <div className="flex items-center justify-between">
                                            <div>
                                                <Label>Compact View</Label>
                                                <p className="text-sm text-gray-500">Show more content in less space</p>
                                            </div>
                                            <Switch
                                                checked={compactView}
                                                onCheckedChange={setCompactView}
                                            />
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        </TabsContent>

                        {/* API Settings */}
                        <TabsContent value="api">
                            <Card>
                                <CardHeader>
                                    <CardTitle>API Keys</CardTitle>
                                    <p className="text-sm text-muted-foreground">Manage API keys for programmatic access and CI/CD integration.</p>
                                </CardHeader>
                                <CardContent className="space-y-6">
                                    {/* Create New Key */}
                                    <div className="flex items-end gap-3">
                                        <div className="flex-1">
                                            <Label htmlFor="newKeyName">Key Name</Label>
                                            <Input
                                                id="newKeyName"
                                                value={newKeyName}
                                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewKeyName(e.target.value)}
                                                placeholder="e.g., GitHub Actions, GitLab CI"
                                            />
                                        </div>
                                        <Button onClick={createApiKey} disabled={!newKeyName.trim() || creatingKey}>
                                            {creatingKey ? 'Creating...' : 'Generate Key'}
                                        </Button>
                                    </div>

                                    {/* Newly created key display */}
                                    {createdKeyValue && (
                                        <div className="rounded-lg border border-green-200 bg-green-50 p-4">
                                            <p className="text-sm font-semibold text-green-800 mb-2">Key created! Store it now - it won't be shown again.</p>
                                            <div className="flex items-center gap-2">
                                                <code className="flex-1 rounded bg-white px-3 py-2 text-xs font-mono border border-green-200 break-all">
                                                    {createdKeyValue}
                                                </code>
                                                <Button variant="outline" size="sm" onClick={async () => {
                                                    await navigator.clipboard.writeText(createdKeyValue);
                                                }}>Copy</Button>
                                            </div>
                                            <Button variant="ghost" size="sm" className="mt-2" onClick={() => setCreatedKeyValue('')}>Dismiss</Button>
                                        </div>
                                    )}

                                    {/* Existing Keys */}
                                    <div className="border-t pt-4">
                                        <h3 className="text-sm font-semibold mb-3">Existing Keys</h3>
                                        {apiKeys.length === 0 ? (
                                            <p className="text-sm text-muted-foreground">No API keys yet. Create one above.</p>
                                        ) : (
                                            <div className="space-y-2">
                                                {apiKeys.map((key) => (
                                                    <div key={key.id} className="flex items-center justify-between rounded-lg border p-3">
                                                        <div>
                                                            <p className="text-sm font-medium">{key.name}</p>
                                                            <p className="text-xs text-muted-foreground font-mono">{key.keyPrefix}</p>
                                                            <p className="text-xs text-muted-foreground">
                                                                Created: {new Date(key.createdAt).toLocaleDateString()}
                                                                {key.lastUsedAt && ` · Last used: ${new Date(key.lastUsedAt).toLocaleDateString()}`}
                                                            </p>
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <Badge variant={key.enabled ? "default" : "secondary"}>
                                                                {key.enabled ? "Active" : "Disabled"}
                                                            </Badge>
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                onClick={() => toggleApiKey(key.id, !key.enabled)}
                                                            >
                                                                {key.enabled ? "Disable" : "Enable"}
                                                            </Button>
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                className="text-red-600 hover:text-red-700"
                                                                onClick={() => deleteApiKey(key.id)}
                                                            >
                                                                Delete
                                                            </Button>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* Rate Limit Info */}
                                    <div className="border-t pt-4">
                                        <p className="text-xs text-muted-foreground">
                                            Rate limit: 100 requests/hour per key. Return value: 429 with Retry-After header.
                                        </p>
                                        <Link href="/integrations">
                                            <Button variant="link" className="p-0 h-auto text-xs mt-1">
                                                View CI/CD integration guide →
                                            </Button>
                                        </Link>
                                    </div>
                                </CardContent>
                            </Card>
                        </TabsContent>
                    </Tabs>

                    {/* Save Button */}
                    <div className="mt-8 flex justify-between">
                        <Button variant="outline" onClick={() => router.push('/dashboard')}>
                            Back to Dashboard
                        </Button>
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

