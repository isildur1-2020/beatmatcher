import { DEFAULT_SETTINGS } from '@beatmatcher/shared';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { adminTrack, matchup } from '../../test/fixtures.ts';
import { createFakeBackend, setupMockApi } from './test-utils/fakeBackend.ts';
import { renderSignedIn } from './test-utils/renderAdmin.tsx';

const api = setupMockApi();

const alpha = adminTrack({ title: 'Alpha Drums', bpm: 120 });
const bravo = adminTrack({ title: 'Bravo Drums', bpm: 126 });
const charlie = adminTrack({ title: 'Charlie Arp', bpm: 124, category: 'arpeggio' });
const delta = adminTrack({ title: 'Delta Drums', bpm: 170 });
const echo = adminTrack({ title: 'Echo Arp', bpm: 122, category: 'arpeggio', enabled: false });
const tracks = [alpha, bravo, charlie, delta, echo];

const m1 = matchup({ leftTrackId: alpha.id, rightTrackId: bravo.id, position: 0 });
const m2 = matchup({ leftTrackId: bravo.id, rightTrackId: charlie.id, position: 1 });
const m3 = matchup({ leftTrackId: alpha.id, rightTrackId: delta.id, position: 2, enabled: false });

async function openMatchups(options: Parameters<typeof createFakeBackend>[0] = {}) {
  const backend = api.use(createFakeBackend({ authenticated: true, tracks, ...options }));
  const result = await renderSignedIn();
  await result.user.click(screen.getByRole('tab', { name: /Matchups/ }));
  return { backend, ...result };
}

const rowTexts = () =>
  within(screen.getByRole('region', { name: 'Play order' }))
    .getAllByRole('listitem')
    .map((li) => li.textContent ?? '');

describe('matchups panel', () => {
  it('explains how the selection mode uses matchups and links to Settings', async () => {
    const { user } = await openMatchups({
      settings: { ...DEFAULT_SETTINGS, selectionMode: 'sequence' },
    });
    const modes = screen.getByRole('region', { name: 'How the game uses them' });
    const current = within(modes)
      .getAllByRole('listitem')
      .find((li) => li.getAttribute('aria-current') === 'true');
    expect(current).toHaveTextContent(/^Sequence: enabled matchups are played in the order/);

    await user.click(within(modes).getByRole('button', { name: /Change the mode in Settings/ }));
    expect(screen.getByRole('tab', { name: /Settings/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { name: 'Game settings' })).toBeInTheDocument();
  });

  it('creates a matchup with the searchable track pickers and a live compatibility check', async () => {
    const { user, backend } = await openMatchups();
    const add = screen.getByRole('button', { name: 'Add matchup' });
    expect(add).toBeDisabled();
    expect(screen.getByText(/Pick a loop for each deck/)).toBeInTheDocument();

    // Deck 1: type to filter, click an option
    const deck1 = screen.getByRole('combobox', { name: 'Deck 1 loop' });
    await user.type(deck1, 'alp');
    expect(deck1).toHaveAttribute('aria-expanded', 'true');
    const options = within(screen.getByRole('listbox', { name: 'Deck 1 loop' })).getAllByRole(
      'option',
    );
    expect(options.map((o) => o.getAttribute('aria-label'))).toEqual([
      'Alpha Drums · 120.0 BPM · Drums',
    ]);
    await user.click(options[0] as HTMLElement);
    expect(deck1).toHaveValue('Alpha Drums');
    expect(deck1).toHaveAttribute('aria-expanded', 'false');

    // Deck 2: keyboard only (search by BPM, arrows, Enter)
    const deck2 = screen.getByRole('combobox', { name: 'Deck 2 loop' });
    await user.click(deck2);
    await user.keyboard('126');
    await user.keyboard('{ArrowDown}{Enter}');
    expect(deck2).toHaveValue('Bravo Drums');

    expect(screen.getByText('Playable: both decks can reach the same tempo.')).toBeInTheDocument();
    const readouts = screen.getAllByRole('definition').map((d) => d.textContent);
    expect(readouts).toEqual(['122.7', '+2.3%', '−2.6%']);
    expect(screen.getByText('BPM difference: 4.9% · pitch range: ±10%')).toBeInTheDocument();

    await user.click(add);
    expect(await screen.findByText('Matchup added.')).toBeInTheDocument();
    expect(backend.calls('POST', '/api/admin/matchups')[0]?.body).toEqual({
      leftTrackId: alpha.id,
      rightTrackId: bravo.id,
      enabled: true,
    });
    expect(rowTexts()).toHaveLength(1);
    expect(rowTexts()[0]).toMatch(/Alpha Drums.*Bravo Drums.*Mixable · 122\.7 BPM/);
    expect(deck1).toHaveValue('');
  });

  it('warns about pairs that cannot be mixed but still allows saving them', async () => {
    const { user, backend } = await openMatchups();
    const pick = async (name: string, title: string) => {
      const box = screen.getByRole('combobox', { name });
      await user.clear(box);
      await user.type(box, title);
      await user.click(
        within(screen.getByRole('listbox', { name })).getByRole('option', {
          name: new RegExp(title),
        }),
      );
    };

    await pick('Deck 1 loop', 'Alpha Drums');
    await pick('Deck 2 loop', 'Delta Drums');
    expect(screen.getByText(/Players will not be able to beatmatch this pair/)).toBeInTheDocument();
    expect(
      screen.getByText('The tempos are too far apart for a ±10% pitch range.'),
    ).toBeInTheDocument();

    await pick('Deck 1 loop', 'Charlie Arp');
    await pick('Deck 2 loop', 'Echo Arp');
    expect(
      screen.getByText('At least one of the two loops must be a drum loop.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Uses a disabled loop or one without an audio file/),
    ).toBeInTheDocument();

    // swap the decks in the form
    await user.click(screen.getByRole('button', { name: 'Swap decks' }));
    expect(screen.getByRole('combobox', { name: 'Deck 1 loop' })).toHaveValue('Echo Arp');
    expect(screen.getByRole('combobox', { name: 'Deck 2 loop' })).toHaveValue('Charlie Arp');

    await user.click(screen.getByRole('switch', { name: 'Enabled' }));
    await user.click(screen.getByRole('button', { name: 'Add matchup' }));
    await waitFor(() => expect(backend.calls('POST', '/api/admin/matchups')).toHaveLength(1));
    expect(backend.calls('POST', '/api/admin/matchups')[0]?.body).toEqual({
      leftTrackId: echo.id,
      rightTrackId: charlie.id,
      enabled: false,
    });
    expect(await screen.findByText('Loop unavailable')).toBeInTheDocument();
  });

  it('does not allow the same loop on both decks', async () => {
    const { user } = await openMatchups();
    for (const name of ['Deck 1 loop', 'Deck 2 loop']) {
      await user.type(screen.getByRole('combobox', { name }), 'Bravo');
      await user.keyboard('{Enter}');
    }
    expect(screen.getByRole('alert')).toHaveTextContent('The same loop is on both decks.');
    expect(screen.getByRole('button', { name: 'Add matchup' })).toBeDisabled();
  });

  it('reorders matchups with the arrow buttons (PUT order) and rolls back on errors', async () => {
    const { user, backend } = await openMatchups({ matchups: [m1, m2, m3] });
    expect(rowTexts().map((t) => t.slice(0, 2))).toEqual(['01', '02', '03']);
    expect(screen.getByRole('button', { name: 'Move matchup 1 up' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move matchup 3 down' })).toBeDisabled();
    expect(screen.getByText('2 of 3 enabled')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Move matchup 2 up' }));
    await waitFor(() => expect(backend.calls('PUT', '/api/admin/matchups/order')).toHaveLength(1));
    expect(backend.calls('PUT', '/api/admin/matchups/order')[0]?.body).toEqual({
      ids: [m2.id, m1.id, m3.id],
    });
    expect(rowTexts()[0]).toMatch(/Bravo Drums.*Charlie Arp/);
    expect(rowTexts()[1]).toMatch(/Alpha Drums.*Bravo Drums/);

    backend.fail('PUT', '/api/admin/matchups/order', 500);
    await user.click(screen.getByRole('button', { name: 'Move matchup 1 down' }));
    expect(
      await screen.findByText(/Could not save the new order, it was undone/),
    ).toBeInTheDocument();
    expect(rowTexts()[0]).toMatch(/Bravo Drums.*Charlie Arp/);
    expect(backend.state.matchups.map((m) => m.id)).toEqual([m2.id, m1.id, m3.id]);
  });

  it('swaps decks, toggles and deletes a matchup', async () => {
    const { user, backend } = await openMatchups({ matchups: [m1, m2, m3] });

    await user.click(screen.getByRole('button', { name: 'Swap the decks of matchup 1' }));
    await waitFor(() => expect(rowTexts()[0]).toMatch(/Bravo Drums.*Alpha Drums/));
    expect(backend.calls('PATCH', `/api/admin/matchups/${m1.id}`)[0]?.body).toEqual({
      leftTrackId: bravo.id,
      rightTrackId: alpha.id,
    });

    const toggle = screen.getByRole('switch', { name: 'Matchup 3 enabled' });
    expect(toggle).not.toBeChecked();
    await user.click(toggle);
    expect(toggle).toBeChecked();
    await waitFor(() =>
      expect(backend.calls('PATCH', `/api/admin/matchups/${m3.id}`)[0]?.body).toEqual({
        enabled: true,
      }),
    );
    expect(screen.getByText('3 of 3 enabled')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Delete matchup 2' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete this matchup?' });
    expect(dialog).toHaveTextContent('“Bravo Drums” vs “Charlie Arp” will be removed.');
    await user.click(within(dialog).getByRole('button', { name: 'Delete matchup' }));
    expect(await screen.findByText('Matchup deleted.')).toBeInTheDocument();
    expect(rowTexts()).toHaveLength(2);
    expect(backend.calls('DELETE', `/api/admin/matchups/${m2.id}`)).toHaveLength(1);
  });

  it('flags curated pairs that are not playable in the list', async () => {
    await openMatchups({ matchups: [m1, m2, m3] });
    const rows = within(screen.getByRole('region', { name: 'Play order' })).getAllByRole(
      'listitem',
    );
    expect(within(rows[0] as HTMLElement).getByText('Mixable · 122.7 BPM')).toBeInTheDocument();
    expect(within(rows[2] as HTMLElement).getByText('Not mixable')).toBeInTheDocument();
  });
});
