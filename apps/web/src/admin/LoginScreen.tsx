import { type CSSProperties, type FormEvent, useRef, useState } from 'react';
import { HeadphonesIcon, PowerIcon, WarningIcon } from '../components/ui/Icons.tsx';
import { LanguageSwitcher } from '../components/ui/LanguageSwitcher.tsx';
import { type MessageKey, useT } from '../i18n/i18n.ts';
import { errorTextClass, inputClass, labelClass } from './components/styles.ts';
import { loginErrorKey } from './lib/errors.ts';
import { useAdmin, useAdminActions } from './state/context.tsx';

/** Master key prompt (there are no user accounts, only the admin key). */
export function LoginScreen() {
  const t = useT();
  const expired = useAdmin((s) => s.sessionExpired);
  const { login } = useAdminActions();
  const inputRef = useRef<HTMLInputElement>(null);
  const [key, setKey] = useState('');
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!key) {
      setError('admin.login.required');
      inputRef.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await login(key);
    } catch (failure) {
      setBusy(false);
      setError(loginErrorKey(failure));
      inputRef.current?.select();
    }
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <div className="flex items-center justify-end gap-2 px-4 py-3">
        <LanguageSwitcher />
        <a href="/" className="pad focus-ring h-9 px-3 text-sm">
          <HeadphonesIcon size={16} />
          {t('admin.backToGame')}
        </a>
      </div>
      <main className="flex flex-1 items-center justify-center px-4 pb-16">
        <form
          noValidate
          onSubmit={(e) => void submit(e)}
          aria-labelledby="admin-login-title"
          className="chassis animate-fade-up w-full max-w-sm rounded-3xl p-6 sm:p-8"
        >
          <div className="lcd mb-6 flex items-center justify-between rounded-lg px-3 py-2 text-xs tracking-[0.3em] uppercase">
            <span>{t('admin.title')}</span>
            <span
              className="led"
              data-on={!error}
              style={{ '--led-color': 'var(--color-deck1)' } as CSSProperties}
            />
          </div>
          <h1 id="admin-login-title" className="text-2xl font-semibold tracking-tight">
            {t('admin.login.title')}
          </h1>
          <p className="mt-2 text-sm text-ink-200">{t('admin.login.subtitle')}</p>

          {expired && (
            <p
              role="status"
              className="mt-4 flex items-start gap-2 rounded-lg border border-led-amber/30 bg-led-amber/5 px-3 py-2 text-sm text-led-amber"
            >
              <WarningIcon size={16} className="mt-0.5 shrink-0" />
              {t('admin.login.expired')}
            </p>
          )}

          <div className="mt-6">
            <label htmlFor="admin-master-key" className={labelClass}>
              {t('admin.login.keyLabel')}
            </label>
            <div className="relative">
              <input
                ref={inputRef}
                id="admin-master-key"
                name="key"
                type={reveal ? 'text' : 'password'}
                autoComplete="current-password"
                autoFocus
                spellCheck={false}
                value={key}
                onChange={(e) => {
                  setKey(e.target.value);
                  setError(null);
                }}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? 'admin-login-error' : undefined}
                className={`${inputClass} pr-16 font-mono`}
              />
              <button
                type="button"
                onClick={() => setReveal((r) => !r)}
                aria-label={reveal ? t('admin.login.hideKey') : t('admin.login.showKey')}
                aria-pressed={reveal}
                className="focus-ring absolute top-1/2 right-1.5 -translate-y-1/2 cursor-pointer rounded px-2 py-1 text-[11px] font-semibold tracking-wider text-ink-300 uppercase hover:text-ink-100"
              >
                {reveal ? t('admin.login.hide') : t('admin.login.show')}
              </button>
            </div>
            {error && (
              <p id="admin-login-error" role="alert" className={errorTextClass}>
                {t(error)}
              </p>
            )}
          </div>

          <button
            type="submit"
            className="pad mt-6 h-11 w-full text-sm font-semibold"
            data-lit="true"
            disabled={busy}
            aria-busy={busy}
          >
            <PowerIcon size={16} />
            {busy ? t('admin.login.submitting') : t('admin.login.submit')}
          </button>
        </form>
      </main>
    </div>
  );
}
