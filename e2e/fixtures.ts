import {
  type APIRequestContext,
  test as base,
  request as playwrightRequest,
} from '@playwright/test';
import { login } from './helpers/api.ts';

/**
 * `admin`: one logged-in API session per worker (the API allows only 5 logins per minute
 * per IP, so tests must not log in again and again).
 */
export const test = base.extend<object, { admin: APIRequestContext }>({
  admin: [
    // eslint-disable-next-line no-empty-pattern -- Playwright requires the fixtures object
    async ({}, use, workerInfo) => {
      const context = await playwrightRequest.newContext({
        baseURL: workerInfo.project.use.baseURL,
      });
      await login(context);
      await use(context);
      await context.dispose();
    },
    { scope: 'worker' },
  ],
});

export { expect } from '@playwright/test';
