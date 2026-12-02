import { DEFAULT_SETTINGS, type GameSettings } from '@beatmatcher/shared';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { adminTrack } from '../../test/fixtures.ts';
import { en } from '../i18n/messages/en.ts';
import { createFakeBackend, setupMockApi } from './test-utils/fakeBackend.ts';
import { renderSignedIn } from './test-utils/renderAdmin.tsx';

const api = setupMockApi();

async function openSettings(settings: GameSettings = DEFAULT_SETTINGS) {
  const backend = api.use(
    createFakeBackend({ authenticated: true, tracks: [adminTrack()], settings }),
  );
  const result = await renderSignedIn();
  await result.user.click(screen.getByRole('tab', { name: /Settings/ }));
  await screen.findByRole('heading', { name: 'Game settings' });
  return { backend, ...result };
}

const saveButton = () => screen.getByRole('button', { name: 'Save settings' });

/** The "change key" button of an action inside one group of the keymap editor. */
function changeKeyButton(group: 'deck1' | 'deck2' | 'active' | 'global', action: string) {
  const heading = screen.getByRole('heading', { name: en[`keys.group.${group}`] });
  const section = heading.closest('section') as HTMLElement;
  return within(section).getByRole('button', { name: `Change key for ${action}` });
}

describe('settings panel', () => {
  it('saves the selection mode, pitch range, physics and a default key (PUT body)', async () => {
    const { user, backend } = await openSettings();
    expect(screen.getByRole('radio', { name: /Random matchup/ })).toBeChecked();
    expect(screen.getByText('All changes saved')).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();

    await user.click(screen.getByRole('radio', { name: /Matchups in order/ }));
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();

    const pitch = screen.getByRole('textbox', { name: 'Pitch range (%)' });
    await user.clear(pitch);
    await user.type(pitch, '12');

    await user.click(screen.getByText('Advanced: turntable physics'));
    const grip = screen.getByRole('textbox', { name: 'Record grip' });
    await user.clear(grip);
    await user.type(grip, '0,995'); // comma decimals are accepted

    // Default keyboard layout: bind deck 1 Start / Stop to M
    const deck1StartStop = changeKeyButton('deck1', en['action.startStop']);
    await user.click(deck1StartStop);
    expect(screen.getByText('Press the new key, or Esc to cancel.')).toBeInTheDocument();
    await user.keyboard('[KeyM]');
    expect(deck1StartStop).toHaveTextContent('M');

    await user.click(saveButton());
    expect(await screen.findByText('Settings saved.')).toBeInTheDocument();
    expect(backend.calls('PUT', '/api/admin/settings')[0]?.body).toEqual({
      selectionMode: 'sequence',
      pitchRangePercent: 12,
      physics: { ...DEFAULT_SETTINGS.physics, recordFriction: 0.995 },
      defaultKeymap: { 'deck1.startStop': ['KeyM'] },
    });
    expect(screen.getByText('All changes saved')).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
  });

  it('moves a key away from the action that used it and can reset the layout', async () => {
    const { user, backend } = await openSettings({
      ...DEFAULT_SETTINGS,
      defaultKeymap: { 'app.help': ['F1'] },
    });
    // admin overrides from the server are shown as custom (reset enabled)
    const reset = (action: string) => `${en['keys.reset']}: ${action}`;
    expect(screen.getByRole('button', { name: reset(en['action.app.help']) })).toBeEnabled();
    expect(
      screen.getAllByRole('button', { name: reset(en['action.startStop']) })[0],
    ).toBeDisabled();

    const deck1StartStop = changeKeyButton('deck1', en['action.startStop']);
    await user.click(deck1StartStop);
    await user.keyboard('[KeyW]'); // built-in key of the active deck's "pitch up"
    expect(
      await screen.findByText(`W was removed from “${en['action.pitchUp']}”.`),
    ).toBeInTheDocument();

    await user.click(saveButton());
    await waitFor(() => expect(backend.calls('PUT', '/api/admin/settings')).toHaveLength(1));
    expect(
      (backend.calls('PUT', '/api/admin/settings')[0]?.body as GameSettings).defaultKeymap,
    ).toEqual({
      'deck1.startStop': ['KeyW'],
      'active.pitchUp': [],
      'app.help': ['F1'],
    });

    await user.click(screen.getByRole('button', { name: en['keys.resetAll'] }));
    await user.click(saveButton());
    await waitFor(() => expect(backend.calls('PUT', '/api/admin/settings')).toHaveLength(2));
    expect(
      (backend.calls('PUT', '/api/admin/settings')[1]?.body as GameSettings).defaultKeymap,
    ).toEqual({});
  });

  it('validates locally and does not send invalid settings', async () => {
    const { user, backend } = await openSettings();
    const pitch = screen.getByRole('textbox', { name: 'Pitch range (%)' });
    await user.clear(pitch);
    await user.type(pitch, '60');
    expect(pitch).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Enter a value between 4 and 50.')).toBeInTheDocument();

    await user.click(saveButton());
    expect(
      await screen.findByText('Fix the highlighted fields before saving.'),
    ).toBeInTheDocument();
    expect(backend.calls('PUT', '/api/admin/settings')).toHaveLength(0);

    // physics errors open the "advanced" section by themselves
    await user.clear(pitch);
    await user.type(pitch, '8');
    const advanced = screen.getByText('Advanced: turntable physics').closest('details');
    expect(advanced).not.toHaveAttribute('open');
    await user.click(screen.getByText('Advanced: turntable physics'));
    const inertia = screen.getByRole('textbox', { name: 'Motor inertia' });
    await user.clear(inertia);
    await user.type(inertia, '1');
    expect(
      within(advanced as HTMLElement).getByText(/greater than 0 and less than 1/),
    ).toBeInTheDocument();
    await user.click(screen.getByText('Advanced: turntable physics')); // close it
    expect(advanced).not.toHaveAttribute('open');

    // a failed save opens the section again so the error is visible
    await user.click(saveButton());
    expect(advanced).toHaveAttribute('open');
    expect(inertia).toHaveAttribute('aria-invalid', 'true');
    expect(backend.calls('PUT', '/api/admin/settings')).toHaveLength(0);
  });

  it('discards local changes and restores the default values', async () => {
    const { user, backend } = await openSettings({
      ...DEFAULT_SETTINGS,
      selectionMode: 'library',
      pitchRangePercent: 20,
    });
    const pitch = screen.getByRole('textbox', { name: 'Pitch range (%)' });
    expect(pitch).toHaveValue('20');
    await user.clear(pitch);
    await user.type(pitch, '30');
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    expect(pitch).toHaveValue('20');
    expect(saveButton()).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Restore default values' }));
    expect(pitch).toHaveValue('10');
    expect(screen.getByRole('radio', { name: /Random matchup/ })).toBeChecked();
    await user.click(saveButton());
    await waitFor(() => expect(backend.state.settings).toEqual(DEFAULT_SETTINGS));
  });

  it('shows an error toast when saving fails and keeps the draft', async () => {
    const { user, backend } = await openSettings();
    backend.fail('PUT', '/api/admin/settings', 400);
    await user.click(screen.getByRole('radio', { name: /Whole library/ }));
    await user.click(saveButton());
    expect(
      await screen.findByText('Could not save the settings. The server rejected these values.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Whole library/ })).toBeChecked();
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
  });
});
