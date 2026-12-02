import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { useToast } from '../../components/ui/Toast.tsx';
import { useLocaleStore } from '../../i18n/i18n.ts';
import AdminApp, { type AdminAppProps } from '../AdminApp.tsx';

/** Resets global (module-level) state shared by the panel between tests. */
export function resetGlobals() {
  window.history.replaceState(null, '', '/admin');
  useLocaleStore.setState({ locale: 'en' });
  useToast.setState({ message: null, id: 0 });
}

/** jsdom has no media playback: stub play/pause on the shared preview element. */
export function stubAudio() {
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  return { play, pause };
}

export function renderAdmin(props: AdminAppProps = {}) {
  resetGlobals();
  const audio = stubAudio();
  const user = userEvent.setup();
  const utils = render(<AdminApp pollIntervalMs={20} {...props} />);
  return { user, audio, ...utils };
}

/** Renders the panel already signed in and waits for the data to load. */
export async function renderSignedIn(props: AdminAppProps = {}) {
  const result = renderAdmin(props);
  await screen.findByRole('tablist');
  await screen.findByRole('heading', { level: 2 });
  return result;
}
