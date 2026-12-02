import { DEFAULT_SETTINGS } from '@beatmatcher/shared';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { Toaster } from '../../components/ui/Toast.tsx';
import {
  type AdminClient,
  type AdminStore,
  type AnalyseAudio,
  createAdminStore,
} from '../state/adminStore.ts';
import { AdminStoreProvider } from '../state/context.tsx';
import { confirmDeclared } from './analysis.ts';
import { resetGlobals } from './renderAdmin.tsx';

/** API client made of mocks, for unit tests that do not need MSW. */
export function fakeClient() {
  return {
    auth: {
      session: vi.fn().mockResolvedValue({ authenticated: true }),
      login: vi.fn().mockResolvedValue(undefined),
      logout: vi.fn().mockResolvedValue(undefined),
    },
    admin: {
      listTracks: vi.fn().mockResolvedValue([]),
      updateTrack: vi.fn(),
      deleteTrack: vi.fn().mockResolvedValue(undefined),
      uploadTrack: vi.fn(),
      listMatchups: vi.fn().mockResolvedValue([]),
      createMatchup: vi.fn(),
      updateMatchup: vi.fn(),
      deleteMatchup: vi.fn().mockResolvedValue(undefined),
      reorderMatchups: vi.fn(),
      getSettings: vi.fn().mockResolvedValue(DEFAULT_SETTINGS),
      updateSettings: vi.fn(),
      mediaStatus: vi.fn().mockResolvedValue({
        total: 0,
        available: 0,
        missing: 0,
        syncing: false,
        lastError: null,
      }),
      mediaSync: vi.fn().mockResolvedValue(undefined),
    },
  } satisfies AdminClient;
}

export type FakeClient = ReturnType<typeof fakeClient>;

/** Renders a component with a store backed by a fake client. */
export function renderWithStore(
  ui: ReactNode,
  client: FakeClient = fakeClient(),
  analyse: AnalyseAudio = vi.fn(confirmDeclared),
) {
  resetGlobals();
  const store: AdminStore = createAdminStore({
    client,
    analyse,
    createAudio: () => document.createElement('audio'),
  });
  const user = userEvent.setup();
  const utils = render(
    <AdminStoreProvider store={store}>
      {ui}
      <Toaster />
    </AdminStoreProvider>,
  );
  return { store, client, analyse, user, ...utils };
}
