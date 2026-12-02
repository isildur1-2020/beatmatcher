import { MAX_UPLOAD_BYTES } from '@beatmatcher/shared';
import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { adminTrack, matchup } from '../../test/fixtures.ts';
import { analyseAudioUrl } from '../audio/analyseTrack.ts';
import { confirmDeclared } from './test-utils/analysis.ts';
import { createFakeBackend, setupMockApi } from './test-utils/fakeBackend.ts';
import { renderSignedIn } from './test-utils/renderAdmin.tsx';

vi.mock('../audio/analyseTrack.ts', () => ({ analyseAudioUrl: vi.fn() }));

const api = setupMockApi();

beforeEach(() => {
  vi.mocked(analyseAudioUrl).mockReset().mockImplementation(confirmDeclared);
});

const alpha = adminTrack({ title: 'Alpha Drums', bpm: 120 });
const bravo = adminTrack({ title: 'Bravo Drums', bpm: 126, enabled: false });
const charlie = adminTrack({
  title: 'Charlie Arp',
  bpm: 124,
  category: 'arpeggio',
  available: false,
  origin: 'upload',
});
const library = [alpha, bravo, charlie];

const rows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1); // minus header
const titles = () =>
  rows().map((row) => (within(row).getAllByRole('textbox')[0] as HTMLInputElement).value);

describe('tracks panel', () => {
  it('lists the library with status badges, search and filters', async () => {
    api.use(createFakeBackend({ authenticated: true, tracks: library }));
    const { user } = await renderSignedIn();

    expect(titles()).toEqual(['Alpha Drums', 'Bravo Drums', 'Charlie Arp']);
    expect(screen.getByText('3 of 3 loops')).toBeInTheDocument();
    const charlieRow = rows()[2] as HTMLElement;
    expect(within(charlieRow).getByText('Missing')).toBeInTheDocument();
    expect(within(charlieRow).getByText('Uploaded')).toBeInTheDocument();
    expect(within(rows()[0] as HTMLElement).getByText('Available')).toBeInTheDocument();
    expect(within(rows()[0] as HTMLElement).getByText('Catalog')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Enabled — Bravo Drums' })).not.toBeChecked();

    await user.type(screen.getByLabelText('Search by title'), 'drums');
    expect(titles()).toEqual(['Alpha Drums', 'Bravo Drums']);
    expect(screen.getByText('2 of 2 loops')).toBeInTheDocument();
    expect(screen.getByText(/3 in the library/)).toBeInTheDocument();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'disabled');
    expect(titles()).toEqual(['Bravo Drums']);

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(titles()).toHaveLength(3);

    await user.selectOptions(screen.getByRole('combobox', { name: 'Category' }), 'arpeggio');
    expect(titles()).toEqual(['Charlie Arp']);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Category' }), 'all');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'missing');
    expect(titles()).toEqual(['Charlie Arp']);

    await user.type(screen.getByLabelText('Search by title'), 'zzz');
    expect(screen.getByText('No loops match these filters.')).toBeInTheDocument();
  });

  it('renders 50 rows at a time with a "show more" button', async () => {
    const many = Array.from({ length: 120 }, (_, i) =>
      adminTrack({ title: `Loop ${String(i).padStart(3, '0')}` }),
    );
    api.use(createFakeBackend({ authenticated: true, tracks: many }));
    const { user } = await renderSignedIn();
    expect(rows()).toHaveLength(50);
    await user.click(screen.getByRole('button', { name: 'Show 50 more' }));
    expect(rows()).toHaveLength(100);
    await user.click(screen.getByRole('button', { name: 'Show 20 more' }));
    expect(rows()).toHaveLength(120);
    expect(screen.queryByRole('button', { name: /^Show \d+ more$/ })).not.toBeInTheDocument();
  });

  it('edits fields inline and saves them with PATCH', async () => {
    const backend = api.use(createFakeBackend({ authenticated: true, tracks: library }));
    const { user } = await renderSignedIn();

    const bpm = screen.getByRole('textbox', { name: 'BPM — Alpha Drums' });
    await user.clear(bpm);
    await user.type(bpm, '128.5{Enter}');
    await waitFor(() =>
      expect(backend.calls('PATCH', `/api/admin/tracks/${alpha.id}`)).toHaveLength(1),
    );
    expect(backend.calls('PATCH', `/api/admin/tracks/${alpha.id}`)[0]?.body).toEqual({
      bpm: 128.5,
    });
    expect(bpm).toHaveValue('128.5');

    const title = screen.getByRole('textbox', { name: 'Title — Alpha Drums' });
    await user.clear(title);
    await user.type(title, '  Alpha Breaks ');
    await user.tab(); // blur commits
    await waitFor(() => expect(backend.state.tracks[0]?.title).toBe('Alpha Breaks'));
    expect(backend.calls('PATCH', '/api/admin/tracks/').at(-1)?.body).toEqual({
      title: 'Alpha Breaks',
    });
    expect(await screen.findByRole('textbox', { name: 'Title — Alpha Breaks' })).toHaveValue(
      'Alpha Breaks',
    );

    const offset = screen.getByRole('textbox', { name: 'Beat offset (ms) — Alpha Breaks' });
    await user.clear(offset);
    await user.type(offset, '35{Enter}');
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Category — Alpha Breaks' }),
      'arpeggio',
    );
    await user.click(screen.getByRole('switch', { name: 'Enabled — Bravo Drums' }));

    await waitFor(() => expect(backend.calls('PATCH', '/api/admin/tracks/')).toHaveLength(5));
    expect(
      backend
        .calls('PATCH', '/api/admin/tracks/')
        .slice(2)
        .map((r) => r.body),
    ).toEqual([{ beatOffsetMs: 35 }, { category: 'arpeggio' }, { enabled: true }]);
    expect(screen.getByRole('switch', { name: 'Enabled — Bravo Drums' })).toBeChecked();
  });

  it('validates inline edits locally and lets Escape restore the saved value', async () => {
    const backend = api.use(createFakeBackend({ authenticated: true, tracks: library }));
    const { user } = await renderSignedIn();

    const bpm = screen.getByRole('textbox', { name: 'BPM — Alpha Drums' });
    await user.clear(bpm);
    await user.type(bpm, '999{Enter}');
    expect(bpm).toHaveAttribute('aria-invalid', 'true');
    expect(bpm).toHaveAccessibleDescription('Enter a BPM between 40 and 250.');

    await user.keyboard('{Escape}');
    expect(bpm).toHaveValue('120');
    expect(bpm).not.toHaveAttribute('aria-invalid');

    const title = screen.getByRole('textbox', { name: 'Title — Alpha Drums' });
    await user.clear(title);
    await user.tab();
    expect(screen.getByText('The title cannot be empty.')).toBeInTheDocument();
    expect(backend.calls('PATCH', '/api/admin/tracks/')).toHaveLength(0);
  });

  it('rolls an optimistic edit back when the API fails', async () => {
    const backend = api.use(createFakeBackend({ authenticated: true, tracks: library }));
    const { user } = await renderSignedIn();
    backend.fail('PATCH', '/api/admin/tracks/', 500);

    const toggle = screen.getByRole('switch', { name: 'Enabled — Alpha Drums' });
    await user.click(toggle);
    expect(
      await screen.findByText(/Could not save “Alpha Drums”, the change was undone/),
    ).toBeInTheDocument();
    expect(toggle).toBeChecked();
    expect(backend.state.tracks[0]?.enabled).toBe(true);
  });

  it('deletes a track after confirmation, warning about its matchups', async () => {
    const pair = matchup({ leftTrackId: alpha.id, rightTrackId: bravo.id });
    const backend = api.use(
      createFakeBackend({ authenticated: true, tracks: library, matchups: [pair] }),
    );
    const { user } = await renderSignedIn();

    await user.click(screen.getByRole('button', { name: 'Delete “Alpha Drums”' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete this loop?' });
    expect(dialog).toHaveTextContent('It is used in 1 matchup, which will be deleted as well.');

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(backend.calls('DELETE', '/api/admin/tracks/')).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'Delete “Alpha Drums”' }));
    await user.click(screen.getByRole('button', { name: 'Delete loop' }));
    expect(await screen.findByText('“Alpha Drums” was deleted.')).toBeInTheDocument();
    expect(titles()).toEqual(['Bravo Drums', 'Charlie Arp']);
    expect(backend.calls('DELETE', `/api/admin/tracks/${alpha.id}`)).toHaveLength(1);

    // the matchup went away with the track
    await user.click(screen.getByRole('tab', { name: /Matchups/ }));
    expect(screen.getByText('No matchups yet. Create the first one above.')).toBeInTheDocument();
  });

  it('uploads a loop as multipart form data', async () => {
    const backend = api.use(createFakeBackend({ authenticated: true, tracks: library }));
    const { user } = await renderSignedIn();

    await user.click(screen.getByRole('button', { name: 'Upload a loop' }));
    const dialog = screen.getByRole('dialog', { name: 'Upload a loop' });
    const file = new File(['RIFF-fake-audio'], 'deep_house_122bpm.wav', { type: 'audio/wav' });
    await user.upload(within(dialog).getByLabelText('Audio file'), file);

    // title and BPM are guessed from the file name
    expect(within(dialog).getByLabelText('Title')).toHaveValue('deep house 122bpm');
    expect(within(dialog).getByLabelText('BPM')).toHaveValue('122');

    await user.clear(within(dialog).getByLabelText('Title'));
    await user.type(within(dialog).getByLabelText('Title'), 'Deep House');
    await user.selectOptions(within(dialog).getByLabelText('Category'), 'arpeggio');
    await user.clear(within(dialog).getByLabelText('Beat offset (ms)'));
    await user.type(within(dialog).getByLabelText('Beat offset (ms)'), '12');
    await user.click(within(dialog).getByRole('switch', { name: 'Available in the game' }));
    await user.click(within(dialog).getByRole('button', { name: 'Upload' }));

    // the beat grid of the new loop is analysed automatically
    expect(
      await screen.findByText(
        '“Deep House” was added to the library. Beat grid verified at 122.0 BPM.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const [upload] = backend.calls('POST', '/api/admin/tracks');
    expect(upload?.body).toEqual({
      fields: {
        title: 'Deep House',
        bpm: '122',
        category: 'arpeggio',
        beatOffsetMs: '12',
        enabled: 'false',
        gridStatus: 'unchecked',
      },
      files: {
        file: {
          filename: 'deep_house_122bpm.wav',
          contentType: 'audio/wav',
          content: 'RIFF-fake-audio',
        },
      },
    });
    expect(titles()).toContain('Deep House');
  });

  it('checks the file size before uploading and shows server-side rejections', async () => {
    const backend = api.use(createFakeBackend({ authenticated: true, tracks: library }));
    const { user } = await renderSignedIn();
    await user.click(screen.getByRole('button', { name: 'Upload a loop' }));
    const dialog = screen.getByRole('dialog', { name: 'Upload a loop' });
    const input = within(dialog).getByLabelText('Audio file');

    const huge = new File(['x'], 'huge.mp3', { type: 'audio/mpeg' });
    Object.defineProperty(huge, 'size', { value: MAX_UPLOAD_BYTES + 1 });
    await user.upload(input, huge);
    expect(input).toHaveAccessibleDescription(/The file is too large \(maximum 20 MB\)/);

    await user.click(within(dialog).getByRole('button', { name: 'Upload' }));
    expect(backend.calls('POST', '/api/admin/tracks')).toHaveLength(0);

    await user.upload(input, new File(['ok'], 'small.mp3', { type: 'audio/mpeg' }));
    await user.type(within(dialog).getByLabelText('BPM'), '100');
    backend.fail('POST', '/api/admin/tracks', 413);
    await user.click(within(dialog).getByRole('button', { name: 'Upload' }));
    expect(
      await within(dialog).findByText('The file is too large for the server.'),
    ).toBeInTheDocument();
  });

  it('previews one loop at a time with a shared audio element', async () => {
    api.use(createFakeBackend({ authenticated: true, tracks: library }));
    const { user, audio } = await renderSignedIn();

    expect(screen.getByRole('button', { name: 'Play a preview of “Charlie Arp”' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Play a preview of “Alpha Drums”' }));
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect((audio.play.mock.contexts[0] as HTMLAudioElement).src).toContain(alpha.url);
    const stop = await screen.findByRole('button', { name: 'Stop the preview of “Alpha Drums”' });

    await user.click(screen.getByRole('button', { name: 'Play a preview of “Bravo Drums”' }));
    expect(audio.play).toHaveBeenCalledTimes(2);
    expect(audio.play.mock.contexts[1]).toBe(audio.play.mock.contexts[0]);
    expect(stop).toHaveAccessibleName('Play a preview of “Alpha Drums”');

    await user.click(screen.getByRole('button', { name: 'Stop the preview of “Bravo Drums”' }));
    expect(audio.pause).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /Stop the preview/ })).not.toBeInTheDocument();
  });

  it('syncs the audio files and polls the status until the sync ends', async () => {
    const backend = api.use(
      createFakeBackend({ authenticated: true, tracks: library, syncPolls: 2 }),
    );
    const { user } = await renderSignedIn();

    const media = screen.getByRole('region', { name: 'Audio files' });
    expect(await within(media).findByText('2 of 3 audio files available')).toBeInTheDocument();
    expect(within(rows()[2] as HTMLElement).getByText('Missing')).toBeInTheDocument();

    await user.click(within(media).getByRole('button', { name: 'Sync now' }));
    expect(within(media).getByRole('button', { name: 'Syncing…' })).toBeDisabled();
    expect(backend.calls('POST', '/api/admin/media/sync')).toHaveLength(1);

    expect(await within(media).findByText('3 of 3 audio files available')).toBeInTheDocument();
    expect(await screen.findByText('Audio sync finished.')).toBeInTheDocument();
    expect(within(media).getByRole('button', { name: 'Sync now' })).toBeEnabled();
    // the track list was reloaded
    await waitFor(() =>
      expect(within(rows()[2] as HTMLElement).getByText('Available')).toBeInTheDocument(),
    );
    expect(backend.calls('GET', '/api/admin/media/status').length).toBeGreaterThanOrEqual(3);
    expect(backend.calls('GET', '/api/admin/tracks')).toHaveLength(2);
  });
});
