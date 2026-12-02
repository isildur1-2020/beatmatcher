import {
  ALLOWED_AUDIO_EXTENSIONS,
  BPM_MAX,
  BPM_MIN,
  BeatOffsetMsSchema,
  BpmSchema,
  MAX_UPLOAD_BYTES,
  type TrackCategory,
  TrackTitleSchema,
} from '@beatmatcher/shared';
import type { MessageKey, TranslationVars } from '../../i18n/i18n.ts';
import { fileExtension } from './trackFilters.ts';

export interface FieldError {
  key: MessageKey;
  vars?: TranslationVars;
}

export type FieldResult<T> = { ok: true; value: T } | { ok: false; error: FieldError };

export const TITLE_MAX_LENGTH = TrackTitleSchema.maxLength ?? 120;
export const OFFSET_MAX_MS = BeatOffsetMsSchema.maxValue ?? 10_000;
export const MAX_UPLOAD_MB = MAX_UPLOAD_BYTES / (1024 * 1024);

const fail = (key: MessageKey, vars?: TranslationVars): { ok: false; error: FieldError } => ({
  ok: false,
  error: vars ? { key, vars } : { key },
});

/** Parses a number typed by a person: accepts "128.5" and "128,5"; blank is NaN. */
export function parseLooseNumber(raw: string): number {
  const text = raw.trim().replace(',', '.');
  if (text === '') return Number.NaN;
  return Number(text);
}

export function validateTitle(raw: string): FieldResult<string> {
  const value = raw.trim();
  if (value === '') return fail('admin.validation.titleRequired');
  if (!TrackTitleSchema.safeParse(value).success) {
    return fail('admin.validation.titleTooLong', { max: TITLE_MAX_LENGTH });
  }
  return { ok: true, value };
}

export function validateBpm(raw: string): FieldResult<number> {
  const value = parseLooseNumber(raw);
  if (!BpmSchema.safeParse(value).success) {
    return fail('admin.validation.bpmRange', { min: BPM_MIN, max: BPM_MAX });
  }
  return { ok: true, value };
}

export function validateOffset(raw: string): FieldResult<number> {
  const value = parseLooseNumber(raw);
  if (!BeatOffsetMsSchema.safeParse(value).success) {
    return fail('admin.validation.offsetRange', { max: OFFSET_MAX_MS });
  }
  return { ok: true, value };
}

export const ACCEPT_AUDIO = ALLOWED_AUDIO_EXTENSIONS.map((ext) => `.${ext}`).join(',');

export function validateAudioFile(file: File | null | undefined): FieldResult<File> {
  if (!file) return fail('admin.validation.fileRequired');
  const ext = fileExtension(file.name);
  if (!(ALLOWED_AUDIO_EXTENSIONS as readonly string[]).includes(ext)) {
    return fail('admin.validation.fileType', { types: ALLOWED_AUDIO_EXTENSIONS.join(', ') });
  }
  if (file.size === 0) return fail('admin.validation.fileEmpty');
  if (file.size > MAX_UPLOAD_BYTES) {
    return fail('admin.validation.fileSize', { max: MAX_UPLOAD_MB });
  }
  return { ok: true, value: file };
}

export interface UploadDraft {
  file: File | null;
  title: string;
  bpm: string;
  category: TrackCategory;
  beatOffsetMs: string;
  enabled: boolean;
}

export interface UploadValues {
  file: File;
  title: string;
  bpm: number;
  category: TrackCategory;
  beatOffsetMs: number;
  enabled: boolean;
}

export type UploadField = 'file' | 'title' | 'bpm' | 'beatOffsetMs';
export type UploadErrors = Partial<Record<UploadField, FieldError>>;

export const EMPTY_UPLOAD: UploadDraft = {
  file: null,
  title: '',
  bpm: '',
  category: 'drum',
  beatOffsetMs: '0',
  enabled: true,
};

export function validateUpload(
  draft: UploadDraft,
): { ok: true; values: UploadValues } | { ok: false; errors: UploadErrors } {
  const file = validateAudioFile(draft.file);
  const title = validateTitle(draft.title);
  const bpm = validateBpm(draft.bpm);
  const offset = validateOffset(draft.beatOffsetMs);
  if (file.ok && title.ok && bpm.ok && offset.ok) {
    return {
      ok: true,
      values: {
        file: file.value,
        title: title.value,
        bpm: bpm.value,
        category: draft.category,
        beatOffsetMs: offset.value,
        enabled: draft.enabled,
      },
    };
  }
  const errors: UploadErrors = {};
  if (!file.ok) errors.file = file.error;
  if (!title.ok) errors.title = title.error;
  if (!bpm.ok) errors.bpm = bpm.error;
  if (!offset.ok) errors.beatOffsetMs = offset.error;
  return { ok: false, errors };
}

/** Multipart body expected by POST /api/admin/tracks. */
export function buildUploadForm(values: UploadValues): FormData {
  const form = new FormData();
  form.append('title', values.title);
  form.append('bpm', String(values.bpm));
  form.append('category', values.category);
  form.append('beatOffsetMs', String(values.beatOffsetMs));
  form.append('enabled', String(values.enabled));
  // analysed right after the upload (see UploadDialog)
  form.append('gridStatus', 'unchecked');
  form.append('file', values.file, values.file.name);
  return form;
}
