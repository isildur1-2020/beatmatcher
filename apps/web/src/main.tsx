import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { GameApp } from './GameApp.tsx';
import { createRuntime } from './game/context.tsx';
import './styles.css';

const AdminApp = lazy(() => import('./admin/AdminApp.tsx'));
const isAdmin = window.location.pathname.replace(/\/+$/, '').startsWith('/admin');

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    {isAdmin ? (
      <Suspense fallback={<div className="p-8 text-ink-300">…</div>}>
        <AdminApp />
      </Suspense>
    ) : (
      <GameApp runtime={createRuntime()} />
    )}
  </StrictMode>,
);
