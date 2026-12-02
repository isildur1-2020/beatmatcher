import { LoginSchema, type Session } from '@beatmatcher/shared';
import type { CookieSerializeOptions } from '@fastify/cookie';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { secretsMatch, signSessionToken, verifySessionToken } from '../auth/crypto.ts';
import type { AppContext } from '../context.ts';
import { unauthorized } from '../errors.ts';

export const SESSION_COOKIE = 'bm_admin';
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
/** Login attempts allowed per IP and window. */
export const LOGIN_RATE_LIMIT = { max: 5, timeWindow: 60_000 } as const;

function cookieOptions(ctx: AppContext): CookieSerializeOptions {
  return {
    httpOnly: true,
    sameSite: 'strict',
    path: '/api',
    secure: ctx.config.cookieSecure,
  };
}

export function isAdminRequest(request: FastifyRequest, ctx: AppContext): boolean {
  return verifySessionToken(ctx.signingKey, request.cookies[SESSION_COOKIE]) !== null;
}

export function authRoutes(app: FastifyInstance, ctx: AppContext): void {
  app.post(
    '/api/auth/login',
    { config: { rateLimit: { ...LOGIN_RATE_LIMIT } } },
    async (request, reply) => {
      const { key } = LoginSchema.parse(request.body);
      if (!secretsMatch(key, ctx.config.adminMasterKey)) {
        request.log.warn('Failed admin login attempt');
        throw unauthorized('Invalid key');
      }
      const token = signSessionToken(ctx.signingKey, { ttlMs: SESSION_TTL_MS });
      reply.setCookie(SESSION_COOKIE, token, {
        ...cookieOptions(ctx),
        maxAge: SESSION_TTL_MS / 1000,
      });
      return reply.code(204).send();
    },
  );

  app.post('/api/auth/logout', async (_request, reply) => {
    reply.clearCookie(SESSION_COOKIE, cookieOptions(ctx));
    return reply.code(204).send();
  });

  app.get('/api/auth/session', async (request): Promise<Session> => ({
    authenticated: isAdminRequest(request, ctx),
  }));
}
