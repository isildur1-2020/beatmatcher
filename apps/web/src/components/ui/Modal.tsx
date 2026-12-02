import { type ReactNode, useEffect, useId, useRef } from 'react';
import { useT } from '../../i18n/i18n.ts';
import { CloseIcon } from './Icons.tsx';

interface ModalProps {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}

/** Accessible modal dialog (Esc closes, focus moves inside and returns afterwards). */
export function Modal({ open, title, description, onClose, children, wide }: ModalProps) {
  const t = useT();
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    return () => previous?.focus?.();
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            e.nativeEvent.stopImmediatePropagation();
            onClose();
          }
        }}
        className={`chassis animate-fade-up flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl outline-none sm:rounded-2xl ${
          wide ? 'sm:max-w-4xl' : 'sm:max-w-lg'
        }`}
      >
        <header className="flex items-start gap-4 border-b border-white/5 px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-lg font-semibold tracking-tight">
              {title}
            </h2>
            {description && (
              <p id={descId} className="mt-1 text-sm text-ink-200">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="pad focus-ring h-9 w-9 shrink-0 cursor-pointer"
            aria-label={t('app.close')}
          >
            <CloseIcon />
          </button>
        </header>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}
