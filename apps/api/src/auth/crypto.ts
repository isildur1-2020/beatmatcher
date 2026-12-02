import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

/**
 * Constant-time comparison of two secrets of any length: both sides are hashed with SHA-256 so
 * `timingSafeEqual` always compares 32-byte digests (no length leak, no exception).
 */
export function secretsMatch(provided: string, expected: string): boolean {
  const a = createHash('sha256').update(provided, 'utf8').digest();
  const b = createHash('sha256').update(expected, 'utf8').digest();
  return timingSafeEqual(a, b);
}

/**
 * Key used to sign admin session tokens. It depends on the master key too, so rotating
 * ADMIN_MASTER_KEY invalidates every existing session.
 */
export function deriveSigningKey(sessionSecret: string, adminMasterKey: string): Buffer {
  return createHmac('sha256', sessionSecret).update(`bm-admin-session:${adminMasterKey}`).digest();
}

const TOKEN_VERSION = 'v1';

const TokenPayloadSchema = z.object({
  sub: z.literal('admin'),
  iat: z.number().int(),
  exp: z.number().int(),
});
export type TokenPayload = z.infer<typeof TokenPayloadSchema>;

const sign = (key: Buffer, data: string) => createHmac('sha256', key).update(data).digest();

/** Stateless token: `v1.<base64url(payload)>.<base64url(HMAC-SHA256)>`, times in ms. */
export function signSessionToken(key: Buffer, options: { ttlMs: number; now?: number }): string {
  const now = options.now ?? Date.now();
  const payload: TokenPayload = { sub: 'admin', iat: now, exp: now + options.ttlMs };
  const body = `${TOKEN_VERSION}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}`;
  return `${body}.${sign(key, body).toString('base64url')}`;
}

/** Returns the payload of a valid, unexpired token, `null` otherwise. */
export function verifySessionToken(
  key: Buffer,
  token: string | undefined,
  now: number = Date.now(),
): TokenPayload | null {
  if (!token || token.length > 1024) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [version, encodedPayload, encodedSignature] = parts as [string, string, string];
  if (version !== TOKEN_VERSION) return null;

  const expected = sign(key, `${version}.${encodedPayload}`);
  const actual = Buffer.from(encodedSignature, 'base64url');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;

  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  const payload = TokenPayloadSchema.safeParse(decoded);
  if (!payload.success || payload.data.exp <= now) return null;
  return payload.data;
}
