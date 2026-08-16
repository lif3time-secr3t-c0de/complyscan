/**
 * Client-side URL validation for scan requests.
 * Mirrors backend validation to give users instant feedback.
 */

const MAX_URL_LENGTH = 2048;

const BLOCKED_HOSTNAMES = new Set([
    'localhost', '127.0.0.1', '::1', '0.0.0.0', '[::1]',
    '169.254.169.254',
]);

const PRIVATE_IP_PREFIXES = [
    '10.', '172.16.', '172.17.', '172.18.', '172.19.',
    '172.20.', '172.21.', '172.22.', '172.23.',
    '172.24.', '172.25.', '172.26.', '172.27.',
    '172.28.', '172.29.', '172.30.', '172.31.',
    '192.168.', '169.254.',
];

function isIPAddress(hostname: string): boolean {
    return /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) ||
           /^[0-9a-f:]+$/i.test(hostname);
}

function isPrivateIP(ip: string): boolean {
    const lower = ip.toLowerCase();
    if (BLOCKED_HOSTNAMES.has(lower)) return true;
    return PRIVATE_IP_PREFIXES.some(prefix => lower.startsWith(prefix));
}

export function validateScanUrl(input: string): string | null {
    const trimmed = input.trim();
    if (!trimmed) return 'Enter a website URL to start scanning.';

    if (trimmed.length > MAX_URL_LENGTH) return 'URL is too long (max 2048 characters).';

    if (/<script|javascript:|on\w+\s*=/i.test(trimmed)) {
        return 'URL contains invalid characters.';
    }

    let parsed: URL;
    try {
        const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
        parsed = new URL(withProto);
    } catch {
        return 'Use a valid URL like example.com or https://example.com.';
    }

    if (!['http:', 'https:'].includes(parsed.protocol)) {
        return 'Only http and https URLs are supported.';
    }

    const hostname = parsed.hostname.toLowerCase();

    if (BLOCKED_HOSTNAMES.has(hostname)) {
        return 'Cannot scan local or internal addresses.';
    }

    if (isIPAddress(hostname)) {
        return 'Raw IP addresses are not allowed. Use a domain name.';
    }

    if (isPrivateIP(hostname)) {
        return 'Cannot scan private or internal network addresses.';
    }

    if (!/\.[a-zA-Z]{2,}$/.test(hostname)) {
        return 'Domain must have a valid extension (e.g., .com, .org).';
    }

    if (parsed.username || parsed.password) {
        return 'URLs with credentials are not allowed.';
    }

    const port = parsed.port;
    if (port) {
        const portNum = parseInt(port, 10);
        const blockedPorts = [22, 23, 25, 135, 139, 445, 1433, 3306, 3389, 5432, 5900, 6379, 8080, 8443, 27017];
        if (blockedPorts.includes(portNum)) {
            return `Port ${port} is not allowed for external scans.`;
        }
    }

    return null;
}
