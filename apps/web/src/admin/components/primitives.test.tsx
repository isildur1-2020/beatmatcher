import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useLocaleStore } from '../../i18n/i18n.ts';
import { Badge } from './Badge.tsx';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import { Field } from './Field.tsx';
import { Select } from './Select.tsx';
import { Switch } from './Switch.tsx';

beforeEach(() => useLocaleStore.setState({ locale: 'en' }));

describe('Switch', () => {
  it('is an accessible on/off switch', async () => {
    const user = userEvent.setup();
    function Harness() {
      const [on, setOn] = useState(false);
      return <Switch checked={on} onChange={setOn} label="Enabled — Loop" />;
    }
    render(<Harness />);
    const sw = screen.getByRole('switch', { name: 'Enabled — Loop' });
    expect(sw).not.toBeChecked();
    await user.click(sw);
    expect(sw).toBeChecked();
    await user.keyboard(' ');
    expect(sw).not.toBeChecked();
  });
});

describe('Field', () => {
  it('wires the label, hint and error to the control', () => {
    render(
      <Field label="BPM" hint="Beats per minute" error="Too fast">
        {(props) => <input {...props} />}
      </Field>,
    );
    const input = screen.getByLabelText('BPM');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Too fast Beats per minute');
  });

  it('leaves the control undecorated without hint or error', () => {
    render(<Field label="Title">{(props) => <input {...props} />}</Field>);
    const input = screen.getByLabelText('Title');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).not.toHaveAttribute('aria-describedby');
  });
});

describe('Select', () => {
  it('reports typed values', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <Select<'a' | 'b'>
        aria-label="Letter"
        value="a"
        options={[
          { value: 'a', label: 'A' },
          { value: 'b', label: 'B' },
        ]}
        onValueChange={onValueChange}
      />,
    );
    await user.selectOptions(screen.getByRole('combobox', { name: 'Letter' }), 'b');
    expect(onValueChange).toHaveBeenCalledWith('b');
  });
});

describe('Badge', () => {
  it('renders its text with a tone', () => {
    render(
      <Badge tone="amber" title="why">
        Missing
      </Badge>,
    );
    const badge = screen.getByText('Missing').parentElement;
    expect(badge).toHaveClass('text-led-amber');
    expect(badge).toHaveAttribute('title', 'why');
  });
});

describe('ConfirmDialog', () => {
  it('confirms or cancels a destructive action', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    let finish!: () => void;
    const onConfirm = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    render(
      <ConfirmDialog
        open
        title="Delete?"
        confirmLabel="Delete it"
        onConfirm={onConfirm}
        onClose={onClose}
      >
        <p>Really?</p>
      </ConfirmDialog>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Delete?' });
    expect(dialog).toHaveTextContent('Really?');

    await user.click(screen.getByRole('button', { name: 'Delete it' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Delete it' })).toBeDisabled();
    finish();
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Delete it' })).toBeEnabled());

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
