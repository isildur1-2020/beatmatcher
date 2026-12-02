import { useEffect, useState } from 'react';
import { WarningIcon } from '../components/ui/Icons.tsx';
import { Toaster } from '../components/ui/Toast.tsx';
import { useT } from '../i18n/i18n.ts';
import { AdminShell } from './AdminShell.tsx';
import { LoginScreen } from './LoginScreen.tsx';
import { cardClass } from './components/styles.ts';
import { type AdminStore, createAdminStore } from './state/adminStore.ts';
import { AdminStoreProvider, useAdmin, useAdminActions } from './state/context.tsx';

export interface AdminAppProps {
  /** Pre-built store (tests). */
  store?: AdminStore;
  /** Media status polling interval while a sync runs (ms). */
  pollIntervalMs?: number;
}

function AdminRoot() {
  const t = useT();
  const auth = useAdmin((s) => s.auth);
  const { checkSession } = useAdminActions();

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  switch (auth) {
    case 'authenticated':
      return <AdminShell />;
    case 'anonymous':
      return <LoginScreen />;
    case 'offline':
      return (
        <main className="flex min-h-dvh items-center justify-center px-4">
          <div className={`${cardClass} max-w-sm px-6 py-10 text-center`} role="alert">
            <WarningIcon size={28} className="mx-auto text-led-amber" />
            <p className="mt-3 text-sm">{t('admin.offline')}</p>
            <button
              type="button"
              className="pad mt-5 h-10 px-5 text-sm"
              onClick={() => void checkSession()}
            >
              {t('app.retry')}
            </button>
          </div>
        </main>
      );
    default:
      return (
        <p className="py-24 text-center text-sm text-ink-300" role="status">
          {t('app.loading')}
        </p>
      );
  }
}

/** Admin panel, lazy-loaded by main.tsx for every URL under /admin. */
export default function AdminApp({ store, pollIntervalMs }: AdminAppProps = {}) {
  const [adminStore] = useState(() => store ?? createAdminStore({ pollIntervalMs }));
  return (
    <AdminStoreProvider store={adminStore}>
      <AdminRoot />
      <Toaster />
    </AdminStoreProvider>
  );
}
