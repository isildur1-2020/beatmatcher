import { ApiErrorSchema } from '@beatmatcher/shared';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  conflict,
  HttpError,
  notFound,
  payloadTooLarge,
  pgErrorCode,
  toApiError,
  unauthorized,
  validationError,
} from './errors.ts';

describe('toApiError', () => {
  it('maps HttpError helpers', () => {
    expect(toApiError(validationError('bad', [{ path: ['x'] }]))).toEqual({
      statusCode: 400,
      body: { error: 'validation_error', message: 'bad', details: [{ path: ['x'] }] },
    });
    expect(toApiError(unauthorized())).toEqual({
      statusCode: 401,
      body: { error: 'unauthorized', message: 'Authentication required' },
    });
    expect(toApiError(notFound('Track not found')).statusCode).toBe(404);
    expect(toApiError(conflict('dup')).body.error).toBe('conflict');
    expect(toApiError(payloadTooLarge()).statusCode).toBe(413);
    expect(toApiError(new HttpError(503, 'unavailable', 'down')).body).toEqual({
      error: 'unavailable',
      message: 'down',
    });
  });

  it('maps zod errors to 400 validation_error with the issues', () => {
    const result = z.object({ a: z.string() }).safeParse({ a: 1 });
    const { statusCode, body } = toApiError(result.error);
    expect(statusCode).toBe(400);
    expect(body.error).toBe('validation_error');
    expect(body.details).toEqual([expect.objectContaining({ path: ['a'] })]);
  });

  it('maps unique and foreign key violations (wrapped by Drizzle) to 409', () => {
    const wrapped = new Error('Failed query', {
      cause: Object.assign(new Error('dup'), { code: '23505' }),
    });
    expect(toApiError(wrapped)).toEqual({
      statusCode: 409,
      body: { error: 'conflict', message: 'The change conflicts with the current data' },
    });
    expect(toApiError(Object.assign(new Error('fk'), { code: '23503' })).statusCode).toBe(409);
  });

  it('maps Fastify/plugin 4xx errors by status', () => {
    const err = Object.assign(new Error('Too big'), { statusCode: 413, code: 'FST_X' });
    expect(toApiError(err)).toEqual({
      statusCode: 413,
      body: { error: 'payload_too_large', message: 'Too big' },
    });
    expect(toApiError(Object.assign(new Error('teapot'), { statusCode: 418 })).body.error).toBe(
      'bad_request',
    );
  });

  it('hides internal errors', () => {
    expect(toApiError(new Error('secret stack'))).toEqual({
      statusCode: 500,
      body: { error: 'internal_error', message: 'Internal server error' },
    });
    expect(toApiError(undefined).statusCode).toBe(500);
  });

  it('always produces the ApiError shape', () => {
    for (const error of [unauthorized(), new Error('x'), validationError('v', { a: 1 })]) {
      expect(ApiErrorSchema.parse(toApiError(error).body)).toEqual(toApiError(error).body);
    }
  });
});

describe('pgErrorCode', () => {
  it('finds SQLSTATE codes through causes only', () => {
    expect(pgErrorCode({ code: '22P02' })).toBe('22P02');
    expect(pgErrorCode({ cause: { cause: { code: '23505' } } })).toBe('23505');
    expect(pgErrorCode({ code: 'ENOENT' })).toBeUndefined();
    expect(pgErrorCode(null)).toBeUndefined();
  });
});
