import {
  type AdminTrack,
  ALLOWED_AUDIO_EXTENSIONS,
  type TrackCategory,
  TRACK_CATEGORIES,
} from '@beatmatcher/shared';
import { type FormEvent, useRef, useState } from 'react';
import { ApiError } from '../../api/client.ts';
import { UploadIcon } from '../../components/ui/Icons.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { useToast } from '../../components/ui/Toast.tsx';
import { useLocale, useT } from '../../i18n/i18n.ts';
import { Field } from '../components/Field.tsx';
import { Select } from '../components/Select.tsx';
import { Switch } from '../components/Switch.tsx';
import { inputClass } from '../components/styles.ts';
import { isUnauthorized } from '../lib/errors.ts';
import { bpmFromFileName, formatMegabytes, titleFromFileName } from '../lib/trackFilters.ts';
import {
  ACCEPT_AUDIO,
  EMPTY_UPLOAD,
  type FieldError,
  MAX_UPLOAD_MB,
  type UploadDraft,
  type UploadErrors,
  buildUploadForm,
  validateAudioFile,
  validateUpload,
} from '../lib/trackValidation.ts';
import { useAdminActions, useFailure } from '../state/context.tsx';
import { outcomeText } from './gridText.ts';

interface UploadDialogProps {
  onClose: () => void;
}

/** Upload a new loop (mounted only while open, so every opening starts from scratch). */
export function UploadDialog({ onClose }: UploadDialogProps) {
  const t = useT();
  const locale = useLocale();
  const { uploadTrack, analyseTrack } = useAdminActions();
  const fail = useFailure();
  const show = useToast((s) => s.show);
  const [draft, setDraft] = useState<UploadDraft>(EMPTY_UPLOAD);
  const [errors, setErrors] = useState<UploadErrors>({});
  const [titleEdited, setTitleEdited] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const message = (error: FieldError | undefined) => (error ? t(error.key, error.vars) : null);
  const update = <K extends keyof UploadDraft>(key: K, value: UploadDraft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const pickFile = (file: File | null) => {
    const check = validateAudioFile(file);
    setErrors((e) => ({ ...e, file: check.ok ? undefined : check.error }));
    if (!file) {
      setDraft((d) => ({ ...d, file: null }));
      return;
    }
    const guessedBpm = bpmFromFileName(file.name);
    setDraft((d) => ({
      ...d,
      file,
      title: titleEdited && d.title ? d.title : titleFromFileName(file.name),
      bpm: d.bpm || (guessedBpm === null ? '' : String(guessedBpm)),
    }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const result = validateUpload(draft);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setBusy(true);
    let track: AdminTrack;
    try {
      track = await uploadTrack(buildUploadForm(result.values));
    } catch (error) {
      setBusy(false);
      if (error instanceof ApiError && (error.status === 413 || error.status === 415)) {
        setErrors((e) => ({
          ...e,
          file: { key: error.status === 413 ? 'admin.error.tooLarge' : 'admin.error.fileType' },
        }));
        return;
      }
      fail(error, 'admin.upload.failed');
      return;
    }

    // The dialog closes right away; the beat grid is analysed in the background.
    onClose();
    const { title } = track;
    show(t('admin.upload.analysing', { title }));
    try {
      const outcome = await analyseTrack(track.id);
      show(t('admin.upload.analysed', { title, outcome: outcomeText(t, locale, outcome) }));
    } catch (error) {
      if (!isUnauthorized(error)) show(t('admin.upload.analysisFailed', { title }));
    }
  };

  const categoryOptions = TRACK_CATEGORIES.map((value) => ({
    value,
    label: t(`category.${value}`),
  }));

  return (
    <Modal
      open
      title={t('admin.upload.title')}
      description={t('admin.upload.description', {
        types: ALLOWED_AUDIO_EXTENSIONS.join(', '),
        max: MAX_UPLOAD_MB,
      })}
      onClose={onClose}
    >
      <form noValidate onSubmit={(e) => void submit(e)} className="grid gap-4 sm:grid-cols-2">
        <Field
          label={t('admin.upload.file')}
          error={message(errors.file)}
          hint={
            draft.file
              ? t('admin.upload.fileInfo', {
                  name: draft.file.name,
                  size: formatMegabytes(draft.file.size, locale),
                })
              : undefined
          }
          className="sm:col-span-2"
        >
          {(props) => (
            <div className="relative">
              {/* The native control is visually hidden: its button text would follow the
                  browser language instead of the panel's. */}
              <input
                {...props}
                ref={fileRef}
                type="file"
                accept={ACCEPT_AUDIO}
                onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
                className="peer sr-only"
              />
              <div
                aria-hidden="true"
                onClick={() => fileRef.current?.click()}
                className={`${inputClass} flex cursor-pointer items-center gap-3 p-1.5! peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-deck1 ${
                  errors.file ? 'border-led-red/70!' : ''
                }`}
              >
                <span className="shrink-0 rounded-md bg-ink-600 px-3 py-1.5 text-sm font-medium">
                  {t('admin.upload.choose')}
                </span>
                <span className="min-w-0 truncate text-ink-200">
                  {draft.file?.name ?? t('admin.upload.noFile')}
                </span>
              </div>
            </div>
          )}
        </Field>

        <Field
          label={t('admin.tracks.col.title')}
          error={message(errors.title)}
          className="sm:col-span-2"
        >
          {(props) => (
            <input
              {...props}
              type="text"
              value={draft.title}
              maxLength={200}
              onChange={(e) => {
                setTitleEdited(true);
                update('title', e.target.value);
              }}
              className={inputClass}
            />
          )}
        </Field>

        <Field label={t('admin.tracks.col.bpm')} error={message(errors.bpm)}>
          {(props) => (
            <input
              {...props}
              type="text"
              inputMode="decimal"
              value={draft.bpm}
              onChange={(e) => update('bpm', e.target.value)}
              className={`${inputClass} font-mono tabular-nums`}
            />
          )}
        </Field>

        <Field label={t('admin.tracks.col.category')}>
          {(props) => (
            <Select<TrackCategory>
              {...props}
              value={draft.category}
              options={categoryOptions}
              onValueChange={(category) => update('category', category)}
            />
          )}
        </Field>

        <Field
          label={t('admin.tracks.col.offset')}
          hint={t('admin.upload.offsetHint')}
          error={message(errors.beatOffsetMs)}
        >
          {(props) => (
            <input
              {...props}
              type="text"
              inputMode="numeric"
              value={draft.beatOffsetMs}
              onChange={(e) => update('beatOffsetMs', e.target.value)}
              className={`${inputClass} font-mono tabular-nums`}
            />
          )}
        </Field>

        <label className="flex cursor-pointer items-center gap-3 self-start pt-6 text-sm">
          <Switch
            checked={draft.enabled}
            label={t('admin.upload.enabled')}
            onChange={(enabled) => update('enabled', enabled)}
          />
          <span aria-hidden="true">{t('admin.upload.enabled')}</span>
        </label>

        <div className="mt-2 flex flex-col-reverse gap-2 sm:col-span-2 sm:flex-row sm:justify-end">
          <button type="button" className="pad h-10 px-4 text-sm" onClick={onClose}>
            {t('app.cancel')}
          </button>
          <button
            type="submit"
            className="pad h-10 px-5 text-sm font-semibold"
            data-lit="true"
            disabled={busy}
            aria-busy={busy}
          >
            <UploadIcon size={16} />
            {busy ? t('admin.upload.submitting') : t('admin.upload.submit')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
