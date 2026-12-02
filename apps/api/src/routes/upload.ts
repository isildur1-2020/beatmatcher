import path from 'node:path';
import type { Readable } from 'node:stream';
import { ALLOWED_AUDIO_EXTENSIONS, MAX_UPLOAD_BYTES } from '@beatmatcher/shared';
import type { FastifyRequest } from 'fastify';
import { HttpError, payloadTooLarge, validationError } from '../errors.ts';
import { discardTempMediaFile, writeTempMediaFile, type TempMediaFile } from '../media/store.ts';

export type AudioExtension = (typeof ALLOWED_AUDIO_EXTENSIONS)[number];

export interface ReceivedUpload {
  /** Text fields of the form (validated later with TrackCreateSchema). */
  fields: Record<string, string>;
  file: TempMediaFile;
  extension: AudioExtension;
}

export const isAllowedExtension = (ext: string): ext is AudioExtension =>
  (ALLOWED_AUDIO_EXTENSIONS as readonly string[]).includes(ext);

export const extensionOf = (fileName: string) => path.extname(fileName).slice(1).toLowerCase();

const tooLarge = () =>
  payloadTooLarge(`The file exceeds the maximum size of ${MAX_UPLOAD_BYTES} bytes`);

async function drain(stream: Readable): Promise<void> {
  for await (const _chunk of stream) {
    // discard
  }
}

/**
 * Read a multipart form with exactly one audio file. The file is streamed to a temporary file in
 * `mediaDir` (hashing it on the way) so large uploads are never buffered in memory.
 */
export async function receiveTrackUpload(
  request: FastifyRequest,
  mediaDir: string,
): Promise<ReceivedUpload> {
  if (!request.isMultipart()) {
    throw new HttpError(415, 'unsupported_media_type', 'Expected a multipart/form-data body');
  }
  const fields: Record<string, string> = {};
  let upload: { file: TempMediaFile; extension: AudioExtension } | null = null;
  let failure: HttpError | null = null;

  try {
    for await (const part of request.parts()) {
      if (part.type === 'field') {
        if (typeof part.value === 'string') fields[part.fieldname] = part.value;
        continue;
      }
      if (upload || failure) {
        await drain(part.file);
        continue;
      }
      const extension = extensionOf(part.filename);
      if (!isAllowedExtension(extension)) {
        await drain(part.file);
        failure = validationError('Unsupported audio file type', [
          {
            path: ['file'],
            message: `Allowed extensions: ${ALLOWED_AUDIO_EXTENSIONS.join(', ')}`,
          },
        ]);
        continue;
      }
      const file = await writeTempMediaFile(mediaDir, part.file, { maxBytes: MAX_UPLOAD_BYTES });
      upload = { file, extension };
      if (part.file.truncated) throw tooLarge();
    }
  } catch (error) {
    await discardTempMediaFile(upload?.file ?? null);
    const code = (error as { code?: unknown }).code;
    if (code === 'FST_REQ_FILE_TOO_LARGE') throw tooLarge();
    if (code === 'FST_FILES_LIMIT') throw validationError('Only one file can be uploaded');
    throw error;
  }

  if (failure || !upload) {
    await discardTempMediaFile(upload?.file ?? null);
    throw (
      failure ??
      validationError('An audio file is required', [{ path: ['file'], message: 'Required' }])
    );
  }
  if (upload.file.size === 0) {
    await discardTempMediaFile(upload.file);
    throw validationError('The audio file is empty', [{ path: ['file'], message: 'Empty file' }]);
  }
  return { fields, ...upload };
}
