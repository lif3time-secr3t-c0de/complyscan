"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UpdateManager = void 0;
const child_process_1 = require("child_process");
const fs_1 = require("fs");
const path_1 = require("path");
class UpdateManager {
    constructor() {
        this.CHECK_INTERVAL = 24 * 3600000; // 24 hours
        this.lastCheck = null;
        this.packageJsonPath = (0, path_1.join)(process.cwd(), 'package.json');
        this.startUpdateCheckCycle();
        console.log('🔄 Update Manager: Started automatic update monitoring');
    }
    static getInstance() {
        if (!UpdateManager.instance) {
            UpdateManager.instance = new UpdateManager();
        }
        return UpdateManager.instance;
    }
    startUpdateCheckCycle() {
        // Initial check after 1 minute
        setTimeout(() => {
            this.checkForUpdates().catch(console.error);
        }, 60000);
        // Regular checks every 24 hours
        setInterval(() => {
            this.checkForUpdates().catch(console.error);
        }, this.CHECK_INTERVAL);
    }
    async checkForUpdates() {
        try {
            console.log('🔍 Checking for dependency updates...');
            const currentDependencies = this.getCurrentDependencies();
            const availableUpdates = await this.getAvailableUpdates();
            const securityVulnerabilities = await this.checkSecurityVulnerabilities();
            const updateRecommendations = this.generateUpdateRecommendations(availableUpdates, securityVulnerabilities);
            const automatedActions = await this.performAutomatedUpdates(updateRecommendations);
            this.lastCheck = new Date();
            const report = {
                timestamp: new Date(),
                availableUpdates,
                securityVulnerabilities,
                updateRecommendations,
                automatedActions
            };
            this.logUpdateReport(report);
            return report;
        }
        catch (error) {
            console.error('Update check failed:', error);
            throw error;
        }
    }
    getCurrentDependencies() {
        try {
            const packageJson = JSON.parse((0, fs_1.readFileSync)(this.packageJsonPath, 'utf8'));
            return {
                ...packageJson.dependencies,
                ...packageJson.devDependencies
            };
        }
        catch (error) {
            console.error('Failed to read package.json:', error);
            return {};
        }
    }
    async getAvailableUpdates() {
        try {
            // Use npm outdated to get available updates
            const output = (0, child_process_1.execSync)('npm outdated --json', { encoding: 'utf8' });
            const outdated = JSON.parse(output);
            const updates = [];
            for (const [pkg, info] of Object.entries(outdated)) {
                const updateInfo = info;
                const current = updateInfo.current;
                const latest = updateInfo.latest;
                if (current !== latest) {
                    const type = this.getUpdateType(current, latest);
                    const severity = this.getUpdateSeverity(type, pkg);
                    updates.push({
                        package: pkg,
                        current,
                        latest,
                        type,
                        severity
                    });
                }
            }
            return updates;
        }
        catch (error) {
            // npm outdated returns exit code 1 when there are updates
            if (error.status === 1 && error.stdout) {
                const outdated = JSON.parse(error.stdout);
                const updates = [];
                for (const [pkg, info] of Object.entries(outdated)) {
                    const updateInfo = info;
                    const current = updateInfo.current;
                    const latest = updateInfo.latest;
                    if (current !== latest) {
                        const type = this.getUpdateType(current, latest);
                        const severity = this.getUpdateSeverity(type, pkg);
                        updates.push({
                            package: pkg,
                            current,
                            latest,
                            type,
                            severity
                        });
                    }
                }
                return updates;
            }
            console.error('Failed to get available updates:', error);
            return [];
        }
    }
    async checkSecurityVulnerabilities() {
        try {
            // Use npm audit to check for security vulnerabilities
            const output = (0, child_process_1.execSync)('npm audit --json', { encoding: 'utf8' });
            const audit = JSON.parse(output);
            const vulnerabilities = [];
            if (audit.vulnerabilities) {
                for (const [pkg, info] of Object.entries(audit.vulnerabilities)) {
                    const vulnInfo = info;
                    vulnerabilities.push({
                        package: pkg,
                        version: vulnInfo.version,
                        severity: vulnInfo.severity,
                        vulnerability: vulnInfo.name || 'Unknown vulnerability',
                        patchedVersions: vulnInfo.patched_versions || 'None',
                        advisory: vulnInfo.advisory || 'No advisory available'
                    });
                }
            }
            return vulnerabilities;
        }
        catch (error) {
            // npm audit returns exit code 1 when vulnerabilities exist
            if (error.status === 1 && error.stdout) {
                const audit = JSON.parse(error.stdout);
                const vulnerabilities = [];
                if (audit.vulnerabilities) {
                    for (const [pkg, info] of Object.entries(audit.vulnerabilities)) {
                        const vulnInfo = info;
                        vulnerabilities.push({
                            package: pkg,
                            version: vulnInfo.version,
                            severity: vulnInfo.severity,
                            vulnerability: vulnInfo.name || 'Unknown vulnerability',
                            patchedVersions: vulnInfo.patched_versions || 'None',
                            advisory: vulnInfo.advisory || 'No advisory available'
                        });
                    }
                }
                return vulnerabilities;
            }
            console.error('Failed to check security vulnerabilities:', error);
            return [];
        }
    }
    getUpdateType(current, latest) {
        const currentParts = current.split('.').map(Number);
        const latestParts = latest.split('.').map(Number);
        if (currentParts[0] !== latestParts[0])
            return 'major';
        if (currentParts[1] !== latestParts[1])
            return 'minor';
        return 'patch';
    }
    getUpdateSeverity(type, packageName) {
        // Critical packages that should always be updated
        const criticalPackages = [
            'express', 'fastify', 'next', 'react', 'typescript', 'node',
            'playwright', 'postgresql', 'redis', 'jsonwebtoken', 'bcrypt'
        ];
        // Security-related packages
        const securityPackages = [
            'helmet', 'cors', 'bcrypt', 'jsonwebtoken', 'cookie-parser',
            'express-rate-limit', 'csurf', 'bcryptjs'
        ];
        if (securityPackages.includes(packageName)) {
            return type === 'major' ? 'high' : 'medium';
        }
        if (criticalPackages.includes(packageName)) {
            return type === 'major' ? 'high' : 'medium';
        }
        return type === 'major' ? 'medium' : 'low';
    }
    generateUpdateRecommendations(updates, vulnerabilities) {
        const recommendations = [];
        // Handle security vulnerabilities first (always recommend update)
        vulnerabilities.forEach(vuln => {
            recommendations.push({
                package: vuln.package,
                action: 'update',
                reason: `Security vulnerability: ${vuln.vulnerability} (${vuln.severity} severity)`,
                confidence: 0.95
            });
        });
        // Handle regular updates
        updates.forEach(update => {
            // Skip if already recommended for security reasons
            if (recommendations.some(r => r.package === update.package)) {
                return;
            }
            let action = 'review';
            let reason = '';
            let confidence = 0.7;
            if (update.type === 'patch') {
                action = 'update';
                reason = 'Patch update - low risk, high stability';
                confidence = 0.9;
            }
            else if (update.type === 'minor') {
                action = 'update';
                reason = 'Minor update - new features, backward compatible';
                confidence = 0.8;
            }
            else if (update.type === 'major') {
                action = 'review';
                reason = 'Major update - may contain breaking changes';
                confidence = 0.6;
            }
            // Increase confidence for critical packages
            if (update.severity === 'high' || update.severity === 'critical') {
                action = 'update';
                confidence = 0.85;
                reason += ' - Critical package';
            }
            recommendations.push({ package: update.package, action, reason, confidence });
        });
        return recommendations;
    }
    async performAutomatedUpdates(recommendations) {
        const actions = [];
        const packagesToUpdate = recommendations
            .filter(rec => rec.action === 'update' && rec.confidence >= 0.8)
            .map(rec => rec.package);
        if (packagesToUpdate.length === 0) {
            actions.push('No safe automated updates available');
            return actions;
        }
        try {
            // Create backup before updating
            const backupContent = (0, fs_1.readFileSync)(this.packageJsonPath, 'utf8');
            const backupPath = this.packageJsonPath + '.backup';
            (0, fs_1.writeFileSync)(backupPath, backupContent);
            actions.push(`Created backup: ${backupPath}`);
            // Update packages
            const updateCommand = `npm update ${packagesToUpdate.join(' ')}`;
            (0, child_process_1.execSync)(updateCommand, { stdio: 'pipe' });
            actions.push(`Updated packages: ${packagesToUpdate.join(', ')}`);
            actions.push('Automated updates completed successfully');
            // Run tests after update
            try {
                (0, child_process_1.execSync)('npm test', { stdio: 'pipe' });
                actions.push('All tests passed after update');
            }
            catch (testError) {
                actions.push('Tests failed after update - rolling back');
                // Rollback if tests fail
                (0, fs_1.writeFileSync)(this.packageJsonPath, backupContent);
                (0, child_process_1.execSync)('npm install', { stdio: 'pipe' });
                actions.push('Rollback completed');
            }
        }
        catch (error) {
            actions.push(`Update failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
        return actions;
    }
    logUpdateReport(report) {
        console.log('📋 Update Report:');
        console.log(`   Timestamp: ${report.timestamp.toISOString()}`);
        console.log(`   Available updates: ${report.availableUpdates.length}`);
        console.log(`   Security vulnerabilities: ${report.securityVulnerabilities.length}`);
        if (report.securityVulnerabilities.length > 0) {
            console.log('   🚨 Security vulnerabilities found:');
            report.securityVulnerabilities.forEach(vuln => {
                console.log(`      • ${vuln.package}@${vuln.version} - ${vuln.severity}: ${vuln.vulnerability}`);
            });
        }
        if (report.automatedActions.length > 0) {
            console.log('   🤖 Automated actions:');
            report.automatedActions.forEach(action => {
                console.log(`      • ${action}`);
            });
        }
        if (report.updateRecommendations.length > 0) {
            console.log('   💡 Update recommendations:');
            report.updateRecommendations.forEach(rec => {
                console.log(`      • ${rec.package}: ${rec.action} - ${rec.reason} (${rec.confidence * 100}% confidence)`);
            });
        }
    }
    getLastCheck() {
        return this.lastCheck;
    }
    async forceCheck() {
        console.log('🔍 Manual update check triggered');
        return this.checkForUpdates();
    }
    async updatePackage(packageName) {
        try {
            (0, child_process_1.execSync)(`npm update ${packageName}`, { stdio: 'pipe' });
            return `Successfully updated ${packageName}`;
        }
        catch (error) {
            throw new Error(`Failed to update ${packageName}: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    }
}
exports.UpdateManager = UpdateManager;
