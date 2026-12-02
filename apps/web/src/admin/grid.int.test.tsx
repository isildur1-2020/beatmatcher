import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { adminTrack } from '../../test/fixtures.ts';
import { analyseAudioUrl } from '../audio/analyseTrack.ts';
import { type AnalysisValue, analysis, confirmDeclared, deferred } from './test-utils/analysis.ts';
import { createFakeBackend, setupMockApi } from './test-utils/fakeBackend.ts';
import { renderSignedIn } from './test-utils/renderAdmin.tsx';

// jsdom cannot decode audio (no OfflineAudioContext): the analysis itself is mocked.
vi.mock('../audio/analyseTrack.ts', () => ({ analyseAudioUrl: vi.fn() }));
const analyse = vi.mocked(analyseAudioUrl);

const api = setupMockApi();

beforeEach(() => {
  analyse.mockReset().mockImplementation(confirmDeclared);
});

const verified = adminTrack({ title: 'Alpha Verified', bpm: 120, gridStatus: 'verified' });
const corrected = adminTrack({ title: 'Bravo Corrected', bpm: 126, gridStatus: 'corrected' });
const doubtful = adminTrack({
  title: 'Charlie Doubtful',
  bpm: 97,
  beatOffsetMs: 40,
  gridStatus: 'doubtful',
});
const fresh = adminTrack({ title: 'Delta Fresh', bpm: 137, gridStatus: 'unchecked' });
const missing = adminTrack({
  title: 'Echo Missing',
  bpm: 110,
  gridStatus: 'unchecked',
  available: false,
});
const library = [verified, corrected, doubtful, fresh, missing];

const rowOf = (title: string) =>
  screen.getByRole('textbox', { name: `Title — ${title}` }).closest('tr') as HTMLElement;
const titles = () =>
  within(screen.getByRole('table'))
    .getAllByRole('row')
    .slice(1)
    .map((row) => (within(row).getAllByRole('textbox')[0] as HTMLInputElement).value);
const gridCard = () => screen.getByRole('region', { name: 'Beat grid' });

async function open(tracks = library) {
  const backend = api.use(createFakeBackend({ authenticated: true, tracks }));
  const result = await renderSignedIn();
  return { backend, ...result };
}

describe('beat grid status', () => {
  it('shows a badge per track, the counts, a filter and the help text', async () => {
    const { user } = await open();
    expect(within(rowOf('Alpha Verified')).getByText('Grid verified')).toBeInTheDocument();
    expect(within(rowOf('Bravo Corrected')).getByText('Grid corrected')).toBeInTheDocument();
    expect(within(rowOf('Charlie Doubtful')).getByText('Needs review')).toBeInTheDocument();
    expect(within(rowOf('Delta Fresh')).getByText('Not analysed')).toBeInTheDocument();

    const card = gridCard();
    expect(card).toHaveTextContent('1 need review');
    expect(card).toHaveTextContent('2 not analysed');
    expect(card).toHaveTextContent('2 verified or corrected');

    await user.selectOptions(screen.getByRole('combobox', { name: 'Beat grid' }), 'unchecked');
    expect(titles()).toEqual(['Delta Fresh', 'Echo Missing']);

    await user.click(within(card).getByRole('button', { name: 'Show the loops to review' }));
    expect(titles()).toEqual(['Charlie Doubtful']);
    expect(screen.getByRole('combobox', { name: 'Beat grid' })).toHaveValue('doubtful');

    await user.click(within(card).getByText('What is the beat grid?'));
    expect(within(card).getByText(/exactly a whole number of beats long/)).toBeVisible();
  });

  it('analyses one track and saves the corrected grid', async () => {
    const { user, backend } = await open();
    analyse.mockResolvedValueOnce(analysis('corrected', 136.991, 0.0123));

    await user.click(
      screen.getByRole('button', { name: 'Analyse the beat grid of “Delta Fresh”' }),
    );
    expect(
      await screen.findByText(
        '“Delta Fresh”: Beat grid corrected: 136.991 BPM, first downbeat at 12 ms.',
      ),
    ).toBeInTheDocument();
    expect(analyse).toHaveBeenCalledWith(fresh.url, 137, expect.any(Function));
    expect(backend.calls('PATCH', `/api/admin/tracks/${fresh.id}`).map((r) => r.body)).toEqual([
      { bpm: 136.991, beatOffsetMs: 12, gridStatus: 'corrected' },
    ]);
    const row = rowOf('Delta Fresh');
    expect(within(row).getByText('Grid corrected')).toBeInTheDocument();
    expect(within(row).getByRole('textbox', { name: 'BPM — Delta Fresh' })).toHaveValue('136.991');
    expect(
      within(row).getByRole('textbox', { name: 'Beat offset (ms) — Delta Fresh' }),
    ).toHaveValue('12');
    // tracks without an audio file cannot be analysed
    expect(
      screen.getByRole('button', { name: 'Analyse the beat grid of “Echo Missing”' }),
    ).toBeDisabled();
  });

  it('only marks doubtful results, without touching BPM or offset', async () => {
    const { user, backend } = await open();
    analyse.mockResolvedValueOnce(analysis('doubtful', 64.2, 0.3));

    await user.click(
      screen.getByRole('button', { name: 'Analyse the beat grid of “Alpha Verified”' }),
    );
    expect(
      await screen.findByText(
        '“Alpha Verified”: The beat grid could not be confirmed: it needs a manual review.',
      ),
    ).toBeInTheDocument();
    expect(backend.calls('PATCH', '/api/admin/tracks/').map((r) => r.body)).toEqual([
      { gridStatus: 'doubtful' },
    ]);
    const row = rowOf('Alpha Verified');
    expect(within(row).getByText('Needs review')).toBeInTheDocument();
    expect(within(row).getByRole('textbox', { name: 'BPM — Alpha Verified' })).toHaveValue('120');
    expect(gridCard()).toHaveTextContent('2 need review');
  });

  it('analyses all shown tracks one by one, with progress and cancel', async () => {
    const { user, backend } = await open();
    const first = deferred<AnalysisValue>();
    const second = deferred<AnalysisValue>();
    analyse.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);

    const card = gridCard();
    // 4 available tracks (Echo Missing has no audio file)
    await user.click(within(card).getByRole('button', { name: 'Analyse all (4)' }));

    const progress = within(card).getByRole('progressbar', { name: 'Beat grid analysis' });
    expect(progress).toHaveAttribute('aria-valuenow', '0');
    expect(progress).toHaveAttribute('aria-valuemax', '4');
    expect(card).toHaveTextContent('Now: “Alpha Verified”');
    expect(within(card).getByRole('button', { name: /Analyse all/ })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Analyse the beat grid of “Delta Fresh”' }),
    ).toBeDisabled();
    expect(within(rowOf('Alpha Verified')).getByText('Analysing…')).toBeInTheDocument();
    expect(analyse).toHaveBeenCalledTimes(1);

    first.resolve(analysis('verified', 120));
    await waitFor(() => expect(progress).toHaveAttribute('aria-valuenow', '1'));
    expect(card).toHaveTextContent('Analysing 1 of 4');
    expect(card).toHaveTextContent('Now: “Bravo Corrected”');

    await user.click(within(card).getByRole('button', { name: 'Cancel analysis' }));
    expect(card).toHaveTextContent('Stopping after the current loop…');
    second.resolve(analysis('corrected', 125.5, 0.02));

    expect(
      await screen.findByText(
        'Analysis cancelled after 2 of 4: 1 verified, 1 corrected, 0 need review, 0 failed.',
        { selector: '[role="status"]' },
      ),
    ).toBeInTheDocument();
    expect(card).toHaveTextContent('Analysis cancelled after 2 of 4');
    expect(analyse).toHaveBeenCalledTimes(2);
    expect(backend.calls('PATCH', '/api/admin/tracks/').map((r) => r.body)).toEqual([
      // Bravo was already "corrected": only the values change
      { bpm: 125.5, beatOffsetMs: 20 },
    ]);
    expect(within(card).getByRole('button', { name: 'Analyse all (4)' })).toBeEnabled();
  });

  it('runs to the end and reports the results, respecting the filters', async () => {
    const { user, backend } = await open();
    analyse.mockResolvedValueOnce(analysis('doubtful', 90));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Beat grid' }), 'unchecked');
    // only Delta Fresh is available among the unchecked ones
    await user.click(within(gridCard()).getByRole('button', { name: 'Analyse all (1)' }));
    expect(
      await within(gridCard()).findByText(
        'Analysis finished: 0 verified, 0 corrected, 1 need review, 0 failed.',
      ),
    ).toBeInTheDocument();
    expect(analyse).toHaveBeenCalledTimes(1);
    expect(backend.calls('PATCH', `/api/admin/tracks/${fresh.id}`)[0]?.body).toEqual({
      gridStatus: 'doubtful',
    });
  });

  it('lets the admin verify a grid by hand after fixing it, and mark it doubtful again', async () => {
    const { user, backend } = await open();

    // unchecked track: no shortcut before a manual edit
    expect(
      screen.queryByRole('button', { name: 'Mark the beat grid of “Delta Fresh” as verified' }),
    ).not.toBeInTheDocument();
    const offset = screen.getByRole('textbox', { name: 'Beat offset (ms) — Delta Fresh' });
    await user.clear(offset);
    await user.type(offset, '25{Enter}');
    const verify = await screen.findByRole('button', {
      name: 'Mark the beat grid of “Delta Fresh” as verified',
    });
    expect(within(rowOf('Delta Fresh')).getByText(/Edited by hand/)).toBeInTheDocument();
    await user.click(verify);
    expect(
      await screen.findByText('“Delta Fresh”: beat grid marked as verified.'),
    ).toBeInTheDocument();
    expect(within(rowOf('Delta Fresh')).getByText('Grid verified')).toBeInTheDocument();
    expect(screen.queryByText(/Edited by hand/)).not.toBeInTheDocument();

    // doubtful tracks can be confirmed after listening to them
    await user.click(
      screen.getByRole('button', { name: 'Mark the beat grid of “Charlie Doubtful” as verified' }),
    );
    await waitFor(() =>
      expect(within(rowOf('Charlie Doubtful')).getByText('Grid verified')).toBeInTheDocument(),
    );

    // and a verified grid can be sent back to review
    await user.click(
      screen.getByRole('button', { name: 'Mark the beat grid of “Alpha Verified” as doubtful' }),
    );
    expect(
      await screen.findByText('“Alpha Verified”: beat grid marked as needing review.'),
    ).toBeInTheDocument();

    expect(backend.calls('PATCH', '/api/admin/tracks/').map((r) => [r.path, r.body])).toEqual([
      [`/api/admin/tracks/${fresh.id}`, { beatOffsetMs: 25 }],
      [`/api/admin/tracks/${fresh.id}`, { gridStatus: 'verified' }],
      [`/api/admin/tracks/${doubtful.id}`, { gridStatus: 'verified' }],
      [`/api/admin/tracks/${verified.id}`, { gridStatus: 'doubtful' }],
    ]);
  });

  it('analyses a freshly uploaded loop and shows the outcome', async () => {
    const { user, backend } = await open([verified]);
    analyse.mockResolvedValueOnce(analysis('corrected', 124.5, 0.03));

    await user.click(screen.getByRole('button', { name: 'Upload a loop' }));
    const dialog = screen.getByRole('dialog', { name: 'Upload a loop' });
    await user.upload(
      within(dialog).getByLabelText('Audio file'),
      new File(['RIFF'], 'groove_125bpm.wav', { type: 'audio/wav' }),
    );
    await user.click(within(dialog).getByRole('button', { name: 'Upload' }));

    expect(
      await screen.findByText(
        '“groove 125bpm” was added to the library. Beat grid corrected: 124.5 BPM, first downbeat at 30 ms.',
      ),
    ).toBeInTheDocument();
    const uploaded = backend.state.tracks.find((t) => t.title === 'groove 125bpm');
    expect(uploaded).toMatchObject({ bpm: 124.5, beatOffsetMs: 30, gridStatus: 'corrected' });
    expect(analyse).toHaveBeenCalledWith(uploaded?.url, 125, expect.any(Function));
    expect(backend.calls('POST', '/api/admin/tracks')[0]?.body).toMatchObject({
      fields: { gridStatus: 'unchecked' },
    });
    expect(within(rowOf('groove 125bpm')).getByText('Grid corrected')).toBeInTheDocument();
  });

  it('keeps the upload when its analysis fails', async () => {
    const { user, backend } = await open([verified]);
    analyse.mockRejectedValueOnce(new Error('EncodingError'));
    await user.click(screen.getByRole('button', { name: 'Upload a loop' }));
    const dialog = screen.getByRole('dialog', { name: 'Upload a loop' });
    await user.upload(within(dialog).getByLabelText('Audio file'), new File(['x'], 'odd.mp3'));
    await user.type(within(dialog).getByLabelText('BPM'), '100');
    await user.click(within(dialog).getByRole('button', { name: 'Upload' }));
    expect(
      await screen.findByText(
        '“odd” was added to the library, but its beat grid could not be analysed.',
      ),
    ).toBeInTheDocument();
    expect(backend.state.tracks.find((t) => t.title === 'odd')?.gridStatus).toBe('unchecked');
    expect(within(rowOf('odd')).getByText('Not analysed')).toBeInTheDocument();
  });
});
