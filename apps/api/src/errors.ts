import type { ApiError } from '@beatmatcher/shared';
import type { FastifyError, FastifyInstance } from 'fastify';
import { ZodError } from 'zod';

/** An error that maps directly to an HTTP response with the {@link ApiError} shape. */
export class HttpError extends Error {
  readonly statusCode: number;
  readonly errorCode: string;
  readonly details: unknown;

  constructor(statusCode: number, errorCode: string, message: string, details?: unknown) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.details = details;
  }
}

export const validationError = (message: string, details?: unknown) =>
  new HttpError(400, 'validation_error', message, details);
export const unauthorized = (message = 'Authentication required') =>
  new HttpError(401, 'unauthorized', message);
export const notFound = (message = 'Not found') => new HttpError(404, 'not_found', message);
export const conflict = (message: string, details?: unknown) =>
  new HttpError(409, 'conflict', message, details);
export const payloadTooLarge = (message = 'Payload too large') =>
  new HttpError(413, 'payload_too_large', message);

/** Generic error codes for HTTP statuses raised by Fastify or its plugins. */
const STATUS_CODES: Record<number, string> = {
  400: 'bad_request',
  401: 'unauthorized',
  403: 'forbidden',
  404: 'not_found',
  405: 'method_not_allowed',
  406: 'not_acceptable',
  409: 'conflict',
  413: 'payload_too_large',
  415: 'unsupported_media_type',
  429: 'rate_limited',
};

/** PostgreSQL error code, looking through Drizzle's `DrizzleQueryError` wrapper (`cause`). */
export function pgErrorCode(error: unknown): string | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current && typeof current === 'object'; depth++) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

export function toApiError(error: unknown): { statusCode: number; body: ApiError } {
  if (error instanceof HttpError) {
    const body: ApiError = { error: error.errorCode, message: error.message };
    if (error.details !== undefined) body.details = error.details;
    return { statusCode: error.statusCode, body };
  }
  if (error instanceof ZodError) {
    return {
      statusCode: 400,
      body: { error: 'validation_error', message: 'Invalid request', details: error.issues },
    };
  }
  const pgCode = pgErrorCode(error);
  if (pgCode === '23505' || pgCode === '23503') {
    return {
      statusCode: 409,
      body: { error: 'conflict', message: 'The change conflicts with the current data' },
    };
  }
  const statusCode = (error as Partial<FastifyError> | undefined)?.statusCode;
  if (typeof statusCode === 'number' && statusCode >= 400 && statusCode < 500) {
    return {
      statusCode,
      body: {
        error: STATUS_CODES[statusCode] ?? 'bad_request',
        message: error instanceof Error ? error.message : 'Bad request',
      },
    };
  }
  return {
    statusCode: 500,
    body: { error: 'internal_error', message: 'Internal server error' },
  };
}

/** Every error (and unknown route) is answered with `{ error, message, details? }`. */
export function registerErrorHandling(app: FastifyInstance): void {
  app.setErrorHandler((error, request, reply) => {
    const { statusCode, body } = toApiError(error);
    if (statusCode >= 500) request.log.error({ err: error }, 'Unhandled error');
    else request.log.debug({ err: error }, 'Request failed');
    return reply.code(statusCode).send(body);
  });

  app.setNotFoundHandler((request, reply) =>
    reply
      .code(404)
      .send({ error: 'not_found', message: `Route ${request.method} ${request.url} not found` }),
  );
}
