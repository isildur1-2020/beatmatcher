import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useLocaleStore } from '../../i18n/i18n.ts';
import { validateBpm } from '../lib/trackValidation.ts';
import { InlineField } from './InlineField.tsx';

beforeEach(() => useLocaleStore.setState({ locale: 'en' }));

function setup(value = '120') {
  const onCommit = vi.fn();
  const user = userEvent.setup();
  const view = render(
    <>
      <InlineField label="BPM — Loop" value={value} validate={validateBpm} onCommit={onCommit} />
      <button type="button">next</button>
    </>,
  );
  const input = screen.getByRole('textbox', { name: 'BPM — Loop' });
  return { onCommit, user, input, ...view };
}

describe('InlineField', () => {
  it('commits a valid value on Enter and on blur', async () => {
    const { onCommit, user, input } = setup();
    await user.clear(input);
    await user.type(input, '128{Enter}');
    expect(onCommit).toHaveBeenLastCalledWith(128);

    await user.clear(input);
    await user.type(input, '99,5');
    await user.click(screen.getByRole('button', { name: 'next' }));
    expect(onCommit).toHaveBeenLastCalledWith(99.5);
    expect(onCommit).toHaveBeenCalledTimes(2);
  });

  it('does not commit when nothing changed', async () => {
    const { onCommit, user, input } = setup();
    await user.click(input);
    await user.tab();
    await user.clear(input);
    await user.type(input, '120{Enter}');
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('explains invalid values and keeps them until fixed or cancelled', async () => {
    const { onCommit, user, input } = setup();
    await user.clear(input);
    await user.type(input, '20{Enter}');
    expect(onCommit).not.toHaveBeenCalled();
    expect(input).toHaveValue('20');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a BPM between 40 and 250.');

    await user.type(input, '0');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(input).toHaveValue('120');
  });

  it('shows the saved value again when it changes (e.g. after a rollback)', async () => {
    const { input, rerender, onCommit } = setup('120');
    rerender(
      <InlineField label="BPM — Loop" value="118" validate={validateBpm} onCommit={onCommit} />,
    );
    expect(input).toHaveValue('118');
  });
});
