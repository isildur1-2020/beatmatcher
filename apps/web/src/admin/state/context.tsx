import { type ReactNode, createContext, useCallback, useContext } from 'react';
import { useStore } from 'zustand';
import { useToast } from '../../components/ui/Toast.tsx';
import { type MessageKey, type TranslationVars, useT } from '../../i18n/i18n.ts';
import { errorMessageKey, isUnauthorized } from '../lib/errors.ts';
import type { AdminState, AdminStore } from './adminStore.ts';

const AdminStoreContext = createContext<AdminStore | null>(null);

export function AdminStoreProvider({
  store,
  children,
}: {
  store: AdminStore;
  children: ReactNode;
}) {
  return <AdminStoreContext.Provider value={store}>{children}</AdminStoreContext.Provider>;
}

export function useAdminStore(): AdminStore {
  const store = useContext(AdminStoreContext);
  if (!store) throw new Error('useAdminStore must be used inside <AdminStoreProvider>');
  return store;
}

export function useAdmin<T>(selector: (state: AdminState) => T): T {
  return useStore(useAdminStore(), selector);
}

/** Actions never change, so components can grab them without re-rendering. */
export function useAdminActions(): AdminState {
  return useAdminStore().getState();
}

/**
 * Shows a toast for a failed request. 401s are skipped: the store already switched
 * back to the login screen.
 */
export function useFailure(): (error: unknown, key?: MessageKey, vars?: TranslationVars) => void {
  const t = useT();
  const show = useToast((s) => s.show);
  return useCallback(
    (error, key, vars) => {
      if (isUnauthorized(error)) return;
      const reason = t(errorMessageKey(error));
      show(key ? `${t(key, vars)} ${reason}` : reason);
    },
    [t, show],
  );
}
