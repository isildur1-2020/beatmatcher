import { describe, expect, it } from 'vitest';
import { deriveSigningKey, secretsMatch, signSessionToken, verifySessionToken } from './crypto.ts';

const key = deriveSigningKey('session-secret-for-tests', 'master-key');
const HOUR = 60 * 60 * 1000;

describe('secretsMatch', () => {
  it('accepts the exact key only', () => {
    expect(secretsMatch('master-key', 'master-key')).toBe(true);
    expect(secretsMatch('master-kez', 'master-key')).toBe(false);
    expect(secretsMatch('Master-key', 'master-key')).toBe(false);
  });

  it('handles different lengths without throwing', () => {
    expect(secretsMatch('', 'master-key')).toBe(false);
    expect(secretsMatch('master-key-but-longer', 'master-key')).toBe(false);
  });
});

describe('deriveSigningKey', () => {
  it('depends on both the session secret and the master key', () => {
    const a = deriveSigningKey('secret', 'key-1');
    expect(a).toHaveLength(32);
    expect(a.equals(deriveSigningKey('secret', 'key-1'))).toBe(true);
    expect(a.equals(deriveSigningKey('secret', 'key-2'))).toBe(false);
    expect(a.equals(deriveSigningKey('other', 'key-1'))).toBe(false);
  });
});

describe('session tokens', () => {
  const now = 1_700_000_000_000;

  it('round-trips a valid token', () => {
    const token = signSessionToken(key, { ttlMs: 12 * HOUR, now });
    expect(token).toMatch(/^v1\.[\w-]+\.[\w-]+$/);
    expect(verifySessionToken(key, token, now + HOUR)).toEqual({
      sub: 'admin',
      iat: now,
      exp: now + 12 * HOUR,
    });
  });

  it('uses the current time by default', () => {
    const token = signSessionToken(key, { ttlMs: HOUR });
    expect(verifySessionToken(key, token)).not.toBeNull();
  });

  it('rejects expired tokens', () => {
    const token = signSessionToken(key, { ttlMs: HOUR, now });
    expect(verifySessionToken(key, token, now + HOUR - 1)).not.toBeNull();
    expect(verifySessionToken(key, token, now + HOUR)).toBeNull();
  });

  it('rejects a tampered payload', () => {
    const token = signSessionToken(key, { ttlMs: HOUR, now });
    const [version, , signature] = token.split('.');
    const forged = Buffer.from(
      JSON.stringify({ sub: 'admin', iat: now, exp: now + 1000 * HOUR }),
    ).toString('base64url');
    expect(verifySessionToken(key, `${version}.${forged}.${signature}`, now)).toBeNull();
  });

  it('rejects a tampered signature or another key', () => {
    const token = signSessionToken(key, { ttlMs: HOUR, now });
    const flipped = token.slice(0, -2) + (token.endsWith('AA') ? 'BB' : 'AA');
    expect(verifySessionToken(key, flipped, now)).toBeNull();
    expect(verifySessionToken(deriveSigningKey('x', 'y'), token, now)).toBeNull();
  });

  it.each([
    undefined,
    '',
    'garbage',
    'v1.only-two',
    'v2.abc.def',
    'v1.!!!.???',
    `v1.${'a'.repeat(2000)}.b`,
  ])('rejects malformed token %#', (token) => {
    expect(verifySessionToken(key, token, now)).toBeNull();
  });

  it('rejects a correctly signed body that is not JSON', async () => {
    const { createHmac } = await import('node:crypto');
    const body = `v1.${Buffer.from('not json').toString('base64url')}`;
    const signature = createHmac('sha256', key).update(body).digest('base64url');
    expect(verifySessionToken(key, `${body}.${signature}`, now)).toBeNull();
    const wrongShape = `v1.${Buffer.from(JSON.stringify({ sub: 'user', iat: 1, exp: now * 2 })).toString('base64url')}`;
    const signature2 = createHmac('sha256', key).update(wrongShape).digest('base64url');
    expect(verifySessionToken(key, `${wrongShape}.${signature2}`, now)).toBeNull();
  });
});
