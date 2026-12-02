import type { AdminTrack } from '@beatmatcher/shared';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { adminTrack } from '../../../test/fixtures.ts';
import { useLocaleStore } from '../../i18n/i18n.ts';
import { MAX_PICKER_OPTIONS, TrackPicker } from './TrackPicker.tsx';

const tracks = [
  adminTrack({ title: 'Alpha Drums', bpm: 120 }),
  adminTrack({ title: 'Bravo Drums', bpm: 126, enabled: false }),
  adminTrack({ title: 'Charlie Arp', bpm: 124, category: 'arpeggio', available: false }),
];

function Harness({
  items = tracks,
  initial = null,
  onChange,
}: {
  items?: AdminTrack[];
  initial?: string | null;
  onChange?: (id: string | null) => void;
}) {
  const [value, setValue] = useState<string | null>(initial);
  return (
    <TrackPicker
      deck={1}
      label="Deck 1 loop"
      tracks={items}
      value={value}
      onChange={(id) => {
        setValue(id);
        onChange?.(id);
      }}
    />
  );
}

beforeEach(() => useLocaleStore.setState({ locale: 'en' }));

describe('TrackPicker', () => {
  it('is a labelled combobox that opens a listbox with title · BPM · category', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const box = screen.getByRole('combobox', { name: 'Deck 1 loop' });
    expect(box).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    await user.click(box);
    expect(box).toHaveAttribute('aria-expanded', 'true');
    const listbox = screen.getByRole('listbox', { name: 'Deck 1 loop' });
    expect(box).toHaveAttribute('aria-controls', listbox.id);
    expect(
      within(listbox)
        .getAllByRole('option')
        .map((o) => o.getAttribute('aria-label')),
    ).toEqual([
      'Alpha Drums · 120.0 BPM · Drums',
      'Bravo Drums · 126.0 BPM · Drums · Disabled',
      'Charlie Arp · 124.0 BPM · Arpeggio · Missing audio file',
    ]);
  });

  it('is fully usable from the keyboard', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const box = screen.getByRole('combobox');
    box.focus();

    await user.keyboard('{ArrowDown}');
    const options = screen.getAllByRole('option');
    expect(box).toHaveAttribute('aria-activedescendant', options[0]?.id);
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');
    expect(box).toHaveAttribute('aria-activedescendant', options[2]?.id); // stops at the end
    await user.keyboard('{ArrowUp}{Enter}');
    expect(onChange).toHaveBeenLastCalledWith(tracks[1]?.id);
    expect(box).toHaveValue('Bravo Drums');
    expect(box).toHaveAttribute('aria-expanded', 'false');

    // reopening highlights the selected option
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('option', { selected: true })).toHaveAttribute('data-active', 'true');

    // typing filters, Escape restores the selected title
    await user.clear(box);
    expect(onChange).toHaveBeenLastCalledWith(null);
    await user.type(box, 'char');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    await user.keyboard('{Escape}');
    expect(box).toHaveAttribute('aria-expanded', 'false');
    expect(box).toHaveValue('');
  });

  it('searches by BPM too and says when nothing matches', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const box = screen.getByRole('combobox');
    await user.type(box, '124');
    expect(screen.getByRole('option', { name: /Charlie Arp/ })).toBeInTheDocument();
    await user.clear(box);
    await user.type(box, 'nothing like this');
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
    expect(screen.getByText('No loops found.')).toBeInTheDocument();
  });

  it('renders a limited number of options', async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: MAX_PICKER_OPTIONS + 7 }, (_, i) =>
      adminTrack({ title: `Loop ${i}` }),
    );
    render(<Harness items={many} />);
    await user.click(screen.getByRole('combobox'));
    expect(screen.getAllByRole('option')).toHaveLength(MAX_PICKER_OPTIONS);
    expect(screen.getByText('7 more — keep typing to narrow the list.')).toBeInTheDocument();
  });

  it('closes on blur and shows the selected track again', async () => {
    const user = userEvent.setup();
    render(
      <>
        <Harness initial={tracks[0]?.id ?? null} />
        <button type="button">elsewhere</button>
      </>,
    );
    const box = screen.getByRole('combobox');
    expect(box).toHaveValue('Alpha Drums');
    await user.type(box, ' xyz');
    await user.click(screen.getByRole('button', { name: 'elsewhere' }));
    expect(box).toHaveValue('Alpha Drums');
    expect(box).toHaveAttribute('aria-expanded', 'false');
  });
});
