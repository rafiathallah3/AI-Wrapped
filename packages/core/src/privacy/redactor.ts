/**
 * Deterministic, browser-safe privacy redactor & NDA project codename generator.
 * Runs BEFORE any prompt enters Prompt Hall of Fame, UI payloads, or optional LLM digests.
 */

const SECRET_PATTERNS: Array<{ regex: RegExp; replacement: string }> = [
  // PEM private keys
  {
    regex: /-----BEGIN [A-Z0-9 ]+PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]+PRIVATE KEY-----/g,
    replacement: '[REDACTED_PRIVATE_KEY]',
  },
  // Bearer / Auth headers
  {
    regex: /\bBearer\s+[A-Za-z0-9._~+/-]{16,}=*/gi,
    replacement: 'Bearer [REDACTED_TOKEN]',
  },
  // OpenAI / Anthropic / Stripe style sk- keys
  {
    regex: /\b(sk-(?:ant-|proj-|live-|test-)?[A-Za-z0-9_-]{16,})\b/g,
    replacement: '[REDACTED_API_KEY]',
  },
  // Google API keys
  {
    regex: /\bAIza[0-9A-Za-z_-]{20,}\b/g,
    replacement: '[REDACTED_GOOGLE_KEY]',
  },
  // GitHub tokens
  {
    regex: /\b(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g,
    replacement: '[REDACTED_GH_TOKEN]',
  },
  // AWS access keys
  {
    regex: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/g,
    replacement: '[REDACTED_AWS_KEY]',
  },
  // Slack tokens
  {
    regex: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/g,
    replacement: '[REDACTED_SLACK_TOKEN]',
  },
  // JWTs (3 dot-separated base64url segments)
  {
    regex: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
    replacement: '[REDACTED_JWT]',
  },
  // Generic .env secret assignments (KEY=value)
  {
    regex: /\b([A-Z0-9_]*(?:KEY|SECRET|TOKEN|PASSWORD|PASSWD|PWD|DSN|DATABASE_URL)[A-Z0-9_]*)\s*=\s*([^\s'"`]+|['"][^'"]+['"])/gi,
    replacement: '$1=[REDACTED]',
  },
  // Email addresses
  {
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    replacement: '[REDACTED_EMAIL]',
  },
  // OS home directory paths (macOS, Linux, Windows)
  {
    regex: /\/(?:Users|home)\/[^/\s"'`]+/g,
    replacement: '~',
  },
  {
    regex: /[A-Za-z]:\\Users\\[^\\\s"'`]+/g,
    replacement: '~',
  },
  // Private IPv4s
  {
    regex: /\b(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b/g,
    replacement: '[REDACTED_IP]',
  },
];

export function redactText(input: string): string {
  if (!input) return '';
  let out = input;
  for (const { regex, replacement } of SECRET_PATTERNS) {
    out = out.replace(regex, replacement);
  }
  return out;
}

/**
 * Fast, deterministic FNV-1a 32-bit hex hash (zero Node crypto dependency so it works in browser too).
 */
export function stableHash(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

const CODENAME_ADJECTIVES = [
  'Obsidian',
  'Nebula',
  'Cobalt',
  'Velvet',
  'Quantum',
  'Solar',
  'Cipher',
  'Apex',
  'Aurora',
  'Kestrel',
  'Vortex',
  'Onyx',
  'Prism',
  'Zenith',
  'Nova',
  'Helios',
  'Monolith',
  'Mirage',
  'Stratos',
  'Pulse',
  'Drift',
  'Vector',
  'Echo',
  'Atlas',
];

const CODENAME_NOUNS = [
  'Forge',
  'Core',
  'Engine',
  'Matrix',
  'Relay',
  'Vault',
  'Studio',
  'Beacon',
  'Craft',
  'Lab',
  'Mesh',
  'Pilot',
  'Spire',
  'Horizon',
  'Orbit',
  'Signal',
];

/**
 * Generates a memorable, NDA-safe codename like "Project Nebula Forge" deterministically from a hash.
 */
export function anonymizeProjectName(pathHash: string, indexFallback?: number): string {
  const numeric = Number.parseInt(pathHash.slice(0, 8), 16) || (indexFallback ?? 1) * 2654435761;
  const adj = CODENAME_ADJECTIVES[Math.abs(numeric) % CODENAME_ADJECTIVES.length] ?? 'Nebula';
  const noun =
    CODENAME_NOUNS[Math.abs(Math.floor(numeric / 31)) % CODENAME_NOUNS.length] ?? 'Forge';
  return `Project ${adj} ${noun}`;
}
