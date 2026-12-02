import { screen, waitFor, within } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { adminTrack } from '../../test/fixtures.ts';
import { MASTER_KEY, createFakeBackend, setupMockApi } from './test-utils/fakeBackend.ts';
import { renderAdmin, renderSignedIn } from './test-utils/renderAdmin.tsx';

const api = setupMockApi();

const tracks = [adminTrack({ title: 'Alpha Drums', bpm: 120 })];

describe('admin authentication', () => {
  it('rejects a wrong master key and opens the panel with the right one', async () => {
    const backend = api.use(createFakeBackend({ tracks }));
    const { user } = renderAdmin();

    const key = await screen.findByLabelText('Master key');
    expect(key).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: 'Unlock' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter the master key.');
    expect(backend.calls('POST', '/api/auth/login')).toHaveLength(0);

    await user.type(key, 'nope');
    await user.click(screen.getByRole('button', { name: 'Unlock' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong master key.');
    expect(key).toHaveAttribute('aria-invalid', 'true');

    await user.clear(key);
    await user.type(key, `${MASTER_KEY}{Enter}`);
    expect(await screen.findByRole('tablist', { name: 'Admin sections' })).toBeInTheDocument();
    expect(await screen.findByDisplayValue('Alpha Drums')).toBeInTheDocument();
    expect(backend.calls('POST', '/api/auth/login').map((r) => r.body)).toEqual([
      { key: 'nope' },
      { key: MASTER_KEY },
    ]);
  });

  it('can reveal the key while typing it', async () => {
    api.use(createFakeBackend());
    const { user } = renderAdmin();
    const key = await screen.findByLabelText('Master key');
    await user.click(screen.getByRole('button', { name: 'Show the master key' }));
    expect(key).toHaveAttribute('type', 'text');
    await user.click(screen.getByRole('button', { name: 'Hide the master key' }));
    expect(key).toHaveAttribute('type', 'password');
  });

  it('explains when there were too many attempts', async () => {
    const backend = api.use(createFakeBackend());
    backend.state.rateLimited = true;
    const { user } = renderAdmin();
    await user.type(await screen.findByLabelText('Master key'), `${MASTER_KEY}{Enter}`);
    expect(await screen.findByRole('alert')).toHaveTextContent(/Too many attempts/);
  });

  it('shows a network error when the server cannot be reached during login', async () => {
    const backend = api.use(createFakeBackend());
    const { user } = renderAdmin();
    const key = await screen.findByLabelText('Master key');
    // network failure only for the login request
    api.server.use(http.post('*/api/auth/login', () => Response.error()));
    await user.type(key, `${MASTER_KEY}{Enter}`);
    expect(await screen.findByRole('alert')).toHaveTextContent('Network error');
    expect(backend.state.authenticated).toBe(false);
  });

  it('shows a retry screen when the session check fails, then recovers', async () => {
    api.use(createFakeBackend({ authenticated: true, tracks }));
    api.server.use(http.get('*/api/auth/session', () => Response.error(), { once: true }));
    const { user } = renderAdmin();
    expect(await screen.findByText('Could not reach the server.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('tablist')).toBeInTheDocument();
  });

  it('goes back to the login screen when the session expires (401)', async () => {
    const backend = api.use(createFakeBackend({ authenticated: true, tracks }));
    const { user } = await renderSignedIn();

    backend.state.authenticated = false; // cookie expired server-side
    await user.click(screen.getByRole('switch', { name: 'Enabled — Alpha Drums' }));

    expect(await screen.findByLabelText('Master key')).toBeInTheDocument();
    expect(screen.getByText(/Your session has expired/)).toBeInTheDocument();
    // No error toast on top of the login screen.
    expect(screen.queryByText(/Could not save/)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('Master key'), `${MASTER_KEY}{Enter}`);
    expect(await screen.findByRole('switch', { name: 'Enabled — Alpha Drums' })).toBeChecked();
  });

  it('signs out', async () => {
    const backend = api.use(createFakeBackend({ authenticated: true, tracks }));
    const { user } = await renderSignedIn();
    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByLabelText('Master key')).toBeInTheDocument();
    expect(screen.getByText('You have signed out.')).toBeInTheDocument();
    expect(screen.queryByText(/session has expired/)).not.toBeInTheDocument();
    expect(backend.calls('POST', '/api/auth/logout')).toHaveLength(1);
    expect(backend.state.authenticated).toBe(false);
  });

  it('switches the language of the whole panel', async () => {
    api.use(createFakeBackend({ authenticated: true, tracks }));
    const { user } = await renderSignedIn();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Admin panel');

    await user.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'es');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Panel de administración');
    const tabs = within(screen.getByRole('tablist'));
    expect(tabs.getByRole('tab', { name: /Enfrentamientos/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toBeInTheDocument();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Idioma' }), 'fr');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Panneau d’administration');
    expect(
      within(screen.getByRole('tablist')).getByRole('tab', { name: /Duels/ }),
    ).toBeInTheDocument();
    await waitFor(() => expect(document.documentElement.lang).toBe('fr'));
  });

  it('keeps the selected tab in the URL and supports arrow keys on the tabs', async () => {
    api.use(createFakeBackend({ authenticated: true, tracks }));
    const { user } = await renderSignedIn();
    const tracksTab = screen.getByRole('tab', { name: /Tracks/ });
    expect(tracksTab).toHaveAttribute('aria-selected', 'true');

    tracksTab.focus();
    await user.keyboard('{ArrowRight}');
    const matchupsTab = screen.getByRole('tab', { name: /Matchups/ });
    expect(matchupsTab).toHaveAttribute('aria-selected', 'true');
    expect(matchupsTab).toHaveFocus();
    expect(window.location.hash).toBe('#matchups');
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName(/Matchups/);

    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: /Settings/ })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowRight}');
    expect(tracksTab).toHaveAttribute('aria-selected', 'true');
  });
});
