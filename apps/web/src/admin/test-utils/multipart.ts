export interface MultipartFile {
  filename: string;
  contentType: string | null;
  content: string;
}

export interface MultipartBody {
  fields: Record<string, string>;
  files: Record<string, MultipartFile>;
}

/**
 * Minimal multipart/form-data parser for test handlers (text payloads only).
 * `request.formData()` cannot be used under jsdom: undici's parser type-checks files
 * against the global `File`, which jsdom replaces.
 */
export function parseMultipart(contentType: string | null, raw: string): MultipartBody {
  const boundary = /boundary=("?)([^";]+)\1/.exec(contentType ?? '')?.[2];
  if (!boundary) throw new Error(`Not a multipart body: ${contentType}`);
  const result: MultipartBody = { fields: {}, files: {} };
  for (const part of raw.split(`--${boundary}`).slice(1, -1)) {
    const text = part.replace(/^\r\n/, '').replace(/\r\n$/, '');
    const split = text.indexOf('\r\n\r\n');
    const head = text.slice(0, split);
    const body = text.slice(split + 4);
    const name = /name="([^"]*)"/.exec(head)?.[1];
    if (!name) continue;
    const filename = /filename="([^"]*)"/.exec(head)?.[1];
    if (filename === undefined) {
      result.fields[name] = body;
    } else {
      result.files[name] = {
        filename,
        contentType: /content-type:\s*([^\r\n]+)/i.exec(head)?.[1] ?? null,
        content: body,
      };
    }
  }
  return result;
}
