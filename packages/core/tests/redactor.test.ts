import { describe, expect, it } from 'vitest';
import { anonymizeProjectName, redactText, stableHash } from '../src/privacy/redactor.js';

describe('Privacy Redactor & NDA Codename Generator', () => {
  it('scrubs API keys, JWTs, emails, env secrets, and OS home paths', () => {
    const raw = [
      'Use sk-ant-api03-abcdefghijklmnopqrstuvwx123456 and AIzaSyDummyKeyValue12345678901234',
      'GitHub: ghp_1234567890abcdefghijklmnopqrstuvwx and AWS AKIAIOSFODNN7EXAMPLE',
      'Token: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U',
      'Email rafia@example.com in /home/rafia/Projects/secret-client/app.ts or /Users/bob/work/x.ts',
      'DATABASE_URL=postgres://admin:supersecret@10.0.1.5:5432/prod',
    ].join('\n');

    const redacted = redactText(raw);
    expect(redacted).not.toContain('sk-ant-');
    expect(redacted).not.toContain('AIzaSy');
    expect(redacted).not.toContain('ghp_12345');
    expect(redacted).not.toContain('AKIAIOSFODNN7EXAMPLE');
    expect(redacted).not.toContain('eyJhbGci');
    expect(redacted).not.toContain('rafia@example.com');
    expect(redacted).not.toContain('/home/rafia');
    expect(redacted).not.toContain('/Users/bob');
    expect(redacted).not.toContain('supersecret');
    expect(redacted).toContain('~/Projects/secret-client/app.ts');
  });

  it('produces stable deterministic NDA project codenames', () => {
    const h = stableHash('/home/dev/secret-client-repo');
    const c1 = anonymizeProjectName(h);
    const c2 = anonymizeProjectName(h);
    expect(c1).toBe(c2);
    expect(c1).toMatch(/^Project [A-Z][a-z]+ [A-Z][a-z]+$/);
  });
});
