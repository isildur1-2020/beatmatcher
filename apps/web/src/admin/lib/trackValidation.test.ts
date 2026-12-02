import { MAX_UPLOAD_BYTES } from '@beatmatcher/shared';
import { describe, expect, it } from 'vitest';
import {
  EMPTY_UPLOAD,
  buildUploadForm,
  parseLooseNumber,
  validateAudioFile,
  validateBpm,
  validateOffset,
  validateTitle,
  validateUpload,
} from './trackValidation.ts';

const file = (name: string, content = 'audio', size?: number) => {
  const f = new File([content], name, { type: 'audio/mpeg' });
  if (size !== undefined) Object.defineProperty(f, 'size', { value: size });
  return f;
};

describe('field validation', () => {
  it('parses numbers typed with a dot or a comma', () => {
    expect(parseLooseNumber(' 128.5 ')).toBe(128.5);
    expect(parseLooseNumber('128,5')).toBe(128.5);
    expect(parseLooseNumber('')).toBeNaN();
    expect(parseLooseNumber('abc')).toBeNaN();
  });

  it('validates titles', () => {
    expect(validateTitle('  Loop  ')).toEqual({ ok: true, value: 'Loop' });
    expect(validateTitle('   ')).toEqual({
      ok: false,
      error: { key: 'admin.validation.titleRequired' },
    });
    expect(validateTitle('x'.repeat(121))).toEqual({
      ok: false,
      error: { key: 'admin.validation.titleTooLong', vars: { max: 120 } },
    });
  });

  it('validates BPMs against the shared range', () => {
    expect(validateBpm('40')).toEqual({ ok: true, value: 40 });
    expect(validateBpm('123,4')).toEqual({ ok: true, value: 123.4 });
    for (const raw of ['39.9', '251', '', 'fast']) {
      expect(validateBpm(raw)).toEqual({
        ok: false,
        error: { key: 'admin.validation.bpmRange', vars: { min: 40, max: 250 } },
      });
    }
  });

  it('validates beat offsets as whole milliseconds', () => {
    expect(validateOffset('0')).toEqual({ ok: true, value: 0 });
    expect(validateOffset('10000')).toEqual({ ok: true, value: 10_000 });
    for (const raw of ['-1', '10001', '1.5', '']) {
      expect(validateOffset(raw).ok).toBe(false);
    }
  });

  it('checks audio files on the client', () => {
    expect(validateAudioFile(null)).toEqual({
      ok: false,
      error: { key: 'admin.validation.fileRequired' },
    });
    expect(validateAudioFile(file('notes.txt'))).toEqual({
      ok: false,
      error: { key: 'admin.validation.fileType', vars: { types: 'mp3, wav, ogg, m4a, flac' } },
    });
    expect(validateAudioFile(file('empty.mp3', ''))).toMatchObject({
      error: { key: 'admin.validation.fileEmpty' },
    });
    expect(validateAudioFile(file('big.mp3', 'x', MAX_UPLOAD_BYTES + 1))).toEqual({
      ok: false,
      error: { key: 'admin.validation.fileSize', vars: { max: 20 } },
    });
    const ok = file('Loop.FLAC', 'x', MAX_UPLOAD_BYTES);
    expect(validateAudioFile(ok)).toEqual({ ok: true, value: ok });
  });
});

describe('upload form', () => {
  it('reports every invalid field at once', () => {
    const result = validateUpload({ ...EMPTY_UPLOAD, beatOffsetMs: '-5' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.errors).sort()).toEqual(['beatOffsetMs', 'bpm', 'file', 'title']);
  });

  it('returns typed values and builds the multipart body', async () => {
    const audio = file('loop.wav');
    const result = validateUpload({
      file: audio,
      title: ' Loop ',
      bpm: '128',
      category: 'arpeggio',
      beatOffsetMs: '15',
      enabled: false,
    });
    expect(result).toEqual({
      ok: true,
      values: {
        file: audio,
        title: 'Loop',
        bpm: 128,
        category: 'arpeggio',
        beatOffsetMs: 15,
        enabled: false,
      },
    });
    if (!result.ok) return;
    const form = buildUploadForm(result.values);
    expect([...form.keys()]).toEqual([
      'title',
      'bpm',
      'category',
      'beatOffsetMs',
      'enabled',
      'gridStatus',
      'file',
    ]);
    expect(form.get('gridStatus')).toBe('unchecked');
    expect(form.get('bpm')).toBe('128');
    expect(form.get('enabled')).toBe('false');
    const sent = form.get('file') as File;
    expect(sent.name).toBe('loop.wav');
    expect(await sent.text()).toBe('audio');
  });
});
