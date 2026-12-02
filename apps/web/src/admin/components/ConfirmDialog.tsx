import { type ReactNode, useState } from 'react';
import { TrashIcon } from '../../components/ui/Icons.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { useT } from '../../i18n/i18n.ts';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  onConfirm: () => Promise<void> | void;
  onClose: () => void;
}

/** "Are you sure?" dialog for destructive actions. */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const t = useT();
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} title={title} onClose={onClose}>
      <div className="space-y-3 text-sm leading-relaxed text-ink-100">{children}</div>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" className="pad h-10 px-4 text-sm" onClick={onClose}>
          {t('app.cancel')}
        </button>
        <button
          type="button"
          className="pad h-10 px-4 text-sm font-semibold text-led-red!"
          disabled={busy}
          aria-busy={busy}
          onClick={() => void confirm()}
        >
          <TrashIcon size={16} />
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
