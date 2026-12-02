import { ApiError } from '../../api/client.ts';
import type { MessageKey } from '../../i18n/i18n.ts';

/** The admin session cookie is missing or expired. */
export function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

/** Message to show for a failed admin request. */
export function errorMessageKey(error: unknown): MessageKey {
  if (!(error instanceof ApiError)) return 'error.generic';
  switch (error.status) {
    case 0:
      return 'error.network';
    case 400:
    case 422:
      return 'admin.error.invalid';
    case 404:
      return 'admin.error.notFound';
    case 409:
      return 'admin.error.conflict';
    case 413:
      return 'admin.error.tooLarge';
    case 415:
      return 'admin.error.fileType';
    case 429:
      return 'admin.error.rateLimited';
    default:
      return 'error.generic';
  }
}

/** Message for a failed login attempt. */
export function loginErrorKey(error: unknown): MessageKey {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'admin.login.wrongKey';
    if (error.status === 429) return 'admin.error.rateLimited';
    if (error.status === 0) return 'error.network';
  }
  return 'error.generic';
}
