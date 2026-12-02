import { type ActionId, resolveKeymap } from '@beatmatcher/shared';
import { useCallback } from 'react';
import { Modal } from '../components/ui/Modal.tsx';
import { useToast } from '../components/ui/Toast.tsx';
import { useGame, useGameState } from '../game/context.tsx';
import { useT } from '../i18n/i18n.ts';
import { KeymapEditor, actionLabelKey } from './KeymapEditor.tsx';
import { useKeyLabel } from './keyLabels.ts';
import { useKeymapStore } from './keymapStore.ts';

/** Player-facing keyboard controls (saved locally on top of the admin defaults). */
export function KeymapDialog() {
  const t = useT();
  const game = useGame();
  const open = useGameState((s) => s.keymapOpen);
  const adminDefaults = useKeymapStore((s) => s.adminDefaults);
  const overrides = useKeymapStore((s) => s.overrides);
  const { assign, clear, resetAction, resetAll } = useKeymapStore.getState();
  const showToast = useToast((s) => s.show);
  const label = useKeyLabel();

  const onAssign = useCallback(
    (action: ActionId, code: string) => {
      const displaced = assign(action, code);
      for (const other of displaced) {
        showToast(t('keys.displaced', { key: label(code), action: t(actionLabelKey(other)) }));
      }
    },
    [assign, label, showToast, t],
  );

  return (
    <Modal
      open={open}
      wide
      title={t('keys.title')}
      description={t('keys.subtitle')}
      onClose={() => game.setKeymapOpen(false)}
    >
      <KeymapEditor
        keymap={resolveKeymap(adminDefaults, overrides)}
        isCustom={(action) => action in overrides}
        onAssign={onAssign}
        onClear={clear}
        onReset={resetAction}
        onResetAll={resetAll}
      />
    </Modal>
  );
}
