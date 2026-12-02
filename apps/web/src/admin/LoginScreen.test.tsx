import { act, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/client.ts';
import { LoginScreen } from './LoginScreen.tsx';
import { fakeClient, renderWithStore } from './test-utils/fakeClient.tsx';

describe('LoginScreen', () => {
  it('focuses the master key field and links back to the game', () => {
    renderWithStore(<LoginScreen />);
    expect(screen.getByLabelText('Master key')).toHaveFocus();
    expect(screen.getByRole('link', { name: /Back to the game/ })).toHaveAttribute('href', '/');
    expect(screen.getByRole('combobox', { name: 'Language' })).toBeInTheDocument();
  });

  it('maps login failures to messages and selects the key for retyping', async () => {
    const client = fakeClient();
    client.auth.login
      .mockRejectedValueOnce(new ApiError(401, 'unauthorized', 'Invalid key'))
      .mockRejectedValueOnce(new ApiError(429, 'rate_limited', 'Slow down'))
      .mockRejectedValueOnce(new ApiError(0, 'network_error', 'offline'));
    const { user, store } = renderWithStore(<LoginScreen />, client);
    const key = screen.getByLabelText('Master key');

    await user.type(key, 'secret{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong master key.');
    expect(key).toHaveAccessibleDescription('Wrong master key.');
    expect((key as HTMLInputElement).selectionStart).toBe(0);
    expect((key as HTMLInputElement).selectionEnd).toBe(6);

    await user.click(screen.getByRole('button', { name: 'Unlock' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many attempts.');

    await user.click(screen.getByRole('button', { name: 'Unlock' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Network error.');
    expect(client.auth.login).toHaveBeenCalledWith('secret');

    await user.click(screen.getByRole('button', { name: 'Unlock' }));
    expect(store.getState().auth).toBe('authenticated');
  });

  it('says when the session expired', () => {
    const { store } = renderWithStore(<LoginScreen />);
    expect(screen.queryByText(/session has expired/)).not.toBeInTheDocument();
    act(() => store.setState({ sessionExpired: true }));
    expect(screen.getByText(/Your session has expired/)).toBeInTheDocument();
  });
});
