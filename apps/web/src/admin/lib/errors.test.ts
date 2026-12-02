import { describe, expect, it } from 'vitest';
import { ApiError } from '../../api/client.ts';
import { errorMessageKey, isUnauthorized, loginErrorKey } from './errors.ts';

const apiError = (status: number) => new ApiError(status, 'x', 'x');

describe('admin error messages', () => {
  it('detects expired sessions', () => {
    expect(isUnauthorized(apiError(401))).toBe(true);
    expect(isUnauthorized(apiError(403))).toBe(false);
    expect(isUnauthorized(new Error('401'))).toBe(false);
  });

  it('maps API failures to messages', () => {
    expect(errorMessageKey(apiError(0))).toBe('error.network');
    expect(errorMessageKey(apiError(400))).toBe('admin.error.invalid');
    expect(errorMessageKey(apiError(404))).toBe('admin.error.notFound');
    expect(errorMessageKey(apiError(409))).toBe('admin.error.conflict');
    expect(errorMessageKey(apiError(413))).toBe('admin.error.tooLarge');
    expect(errorMessageKey(apiError(415))).toBe('admin.error.fileType');
    expect(errorMessageKey(apiError(429))).toBe('admin.error.rateLimited');
    expect(errorMessageKey(apiError(500))).toBe('error.generic');
    expect(errorMessageKey(new TypeError('boom'))).toBe('error.generic');
  });

  it('maps login failures to messages', () => {
    expect(loginErrorKey(apiError(401))).toBe('admin.login.wrongKey');
    expect(loginErrorKey(apiError(429))).toBe('admin.error.rateLimited');
    expect(loginErrorKey(apiError(0))).toBe('error.network');
    expect(loginErrorKey(apiError(500))).toBe('error.generic');
  });
});
