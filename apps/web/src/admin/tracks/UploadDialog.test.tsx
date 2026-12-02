import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { adminTrack } from '../../../test/fixtures.ts';
import { ApiError } from '../../api/client.ts';
import { fakeClient, renderWithStore } from '../test-utils/fakeClient.tsx';
import { UploadDialog } from './UploadDialog.tsx';

function setup() {
  const onClose = vi.fn();
  const client = fakeClient();
  const view = renderWithStore(<UploadDialog onClose={onClose} />, client);
  // let invalid extensions through the accept filter to test our own validation
  const user = userEvent.setup({ applyAccept: false });
  return { ...view, user, onClose, client };
}

describe('UploadDialog', () => {
  it('validates every field before uploading', async () => {
    const { user, client } = setup();
    await user.click(screen.getByRole('button', { name: 'Upload' }));
    expect(screen.getByText('Choose an audio file.')).toBeInTheDocument();
    expect(screen.getByText('The title cannot be empty.')).toBeInTheDocument();
    expect(screen.getByText('Enter a BPM between 40 and 250.')).toBeInTheDocument();
    expect(screen.getByLabelText('BPM')).toHaveAttribute('aria-invalid', 'true');
    expect(client.admin.uploadTrack).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('BPM'), '1');
    expect(screen.getByLabelText('BPM')).not.toHaveAttribute('aria-invalid');
  });

  it('rejects unsupported files right away', async () => {
    const { user } = setup();
    await user.upload(screen.getByLabelText('Audio file'), new File(['x'], 'notes.txt'));
    expect(screen.getByLabelText('Audio file')).toHaveAccessibleDescription(
      /Unsupported file type\. Allowed: mp3, wav, ogg, m4a, flac\./,
    );
  });

  it('keeps a title typed by the user when the file changes', async () => {
    const { user } = setup();
    const input = screen.getByLabelText('Audio file');
    await user.upload(input, new File(['x'], 'first_loop.mp3'));
    expect(screen.getByLabelText('Title')).toHaveValue('first loop');
    await user.clear(screen.getByLabelText('Title'));
    await user.type(screen.getByLabelText('Title'), 'My title');
    await user.upload(input, new File(['x'], 'second.mp3'));
    expect(screen.getByLabelText('Title')).toHaveValue('My title');
    expect(screen.getByLabelText('Audio file')).toHaveAccessibleDescription(/second\.mp3 · 0 MB/);
  });

  it('uploads and closes', async () => {
    const { user, client, onClose, analyse } = setup();
    const uploaded = adminTrack({ title: 'Loop', bpm: 120 });
    client.admin.uploadTrack.mockResolvedValueOnce(uploaded);
    await user.upload(screen.getByLabelText('Audio file'), new File(['abc'], 'Loop.ogg'));
    await user.type(screen.getByLabelText('BPM'), '100');
    await user.click(screen.getByRole('button', { name: 'Upload' }));
    expect(onClose).toHaveBeenCalled();
    const form = client.admin.uploadTrack.mock.calls[0]?.[0] as FormData;
    expect(
      Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === 'string')),
    ).toEqual({
      title: 'Loop',
      bpm: '100',
      category: 'drum',
      beatOffsetMs: '0',
      enabled: 'true',
      gridStatus: 'unchecked',
    });
    expect((form.get('file') as File).name).toBe('Loop.ogg');
    // the new track is analysed right away and the toast shows the outcome
    expect(
      await screen.findByText('“Loop” was added to the library. Beat grid verified at 120.0 BPM.'),
    ).toBeInTheDocument();
    expect(analyse).toHaveBeenCalledWith(uploaded.url, 120, expect.any(Function));
  });

  it('shows the server rejection on the file field', async () => {
    const { user, client, onClose } = setup();
    client.admin.uploadTrack.mockRejectedValueOnce(new ApiError(415, 'unsupported', 'no'));
    await user.upload(screen.getByLabelText('Audio file'), new File(['abc'], 'Loop.m4a'));
    await user.type(screen.getByLabelText('BPM'), '100');
    await user.click(screen.getByRole('button', { name: 'Upload' }));
    expect(
      await screen.findByText('The server does not accept this file type.'),
    ).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Upload' })).toBeEnabled();
  });
});
