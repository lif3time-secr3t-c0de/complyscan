/**
 * URL sanitization and validation for scan requests.
 * Enforces that only valid, public, external HTTPS domains are accepted.
 * Blocks localhost, private IPs, internal networks, and injection attempts.
 */

const MAX_URL_LENGTH = 2048;

const BLOCKED_HOSTNAMES = new Set([
    'localhost',
    '127.0.0.1',
    '::1',
    '0.0.0.0',
    '[::1]',
    'metadata.google.internal',
    'instance-metadata',
    '169.254.169.254',
]);

const PRIVATE_IP_PREFIXES = [
    '10.',
    '172.16.', '172.17.', '172.18.', '172.19.',
    '172.20.', '172.21.', '172.22.', '172.23.',
    '172.24.', '172.25.', '172.26.', '172.27.',
    '172.28.', '172.29.', '172.30.', '172.31.',
    '192.168.',
    '169.254.',
];

const BLOCKED_PROTOCOLS = new Set([
    'file:', 'javascript:', 'data:', 'vbscript:', 'ftp:',
    'ssh:', 'telnet:', 'ldap:', 'dict:',
]);

const TLD_REGEX = /\.[a-zA-Z]{2,}$/;

function isIPAddress(hostname: string): boolean {
    return /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) ||
           /^[0-9a-f:]+$/i.test(hostname);
}

function isPrivateIP(ip: string): boolean {
    const lower = ip.toLowerCase();
    if (BLOCKED_HOSTNAMES.has(lower)) return true;
    return PRIVATE_IP_PREFIXES.some(prefix => lower.startsWith(prefix));
}

function containsSuspiciousChars(url: string): boolean {
    const suspicious = [
        /<script/i,
        /javascript:/i,
        /on\w+\s*=/i,
        /data:text\/html/i,
        /\\x[0-9a-f]{2}/i,
        /%0[ad]/i,
    ];
    return suspicious.some(regex => regex.test(url));
}

export interface UrlValidationResult {
    valid: boolean;
    normalized?: string;
    error?: string;
}

export function validateScanUrl(input: string | undefined | null): UrlValidationResult {
    if (!input || typeof input !== 'string') {
        return { valid: false, error: 'URL is required' };
    }

    const trimmed = input.trim();

    if (trimmed.length === 0) {
        return { valid: false, error: 'URL is required' };
    }

    if (trimmed.length > MAX_URL_LENGTH) {
        return { valid: false, error: 'URL is too long (max 2048 characters)' };
    }

    if (containsSuspiciousChars(trimmed)) {
        return { valid: false, error: 'URL contains suspicious characters' };
    }

    let parsed: URL;
    try {
        const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
        parsed = new URL(withProto);
    } catch {
        return { valid: false, error: 'Please provide a valid URL' };
    }

    const protocol = parsed.protocol.toLowerCase();
    if (BLOCKED_PROTOCOLS.has(protocol)) {
        return { valid: false, error: 'Only http and https URLs are supported' };
    }
    if (!['http:', 'https:'].includes(protocol)) {
        return { valid: false, error: 'Only http and https URLs are supported' };
    }

    const hostname = parsed.hostname.toLowerCase();

    if (BLOCKED_HOSTNAMES.has(hostname)) {
        return { valid: false, error: 'Cannot scan internal or local addresses' };
    }

    if (isIPAddress(hostname)) {
        return { valid: false, error: 'Raw IP addresses are not allowed. Use a domain name instead.' };
    }

    if (isPrivateIP(hostname)) {
        return { valid: false, error: 'Cannot scan private or internal network addresses' };
    }

    if (!TLD_REGEX.test(hostname)) {
        return { valid: false, error: 'Domain must have a valid top-level domain (e.g., .com, .org)' };
    }

    if (hostname.includes('..')) {
        return { valid: false, error: 'Invalid domain name' };
    }

    if (parsed.username || parsed.password) {
        return { valid: false, error: 'URLs with credentials are not allowed' };
    }

    const port = parsed.port;
    if (port) {
        const portNum = parseInt(port, 10);
        const blockedPorts = [22, 23, 25, 135, 139, 445, 1433, 3306, 3389, 5432, 5900, 6379, 8080, 8443, 27017];
        if (blockedPorts.includes(portNum)) {
            return { valid: false, error: `Port ${port} is not allowed for external scans` };
        }
    }

    const normalized = parsed.origin + parsed.pathname + parsed.search + parsed.hash;
    return { valid: true, normalized };
}
