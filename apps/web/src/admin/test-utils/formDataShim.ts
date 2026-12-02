import { File as NodeFile } from 'node:buffer';

/**
 * jsdom ships its own FormData/File, which Node's fetch (undici) cannot serialize: a
 * multipart request with a jsdom File fails before reaching MSW. This wraps `fetch` so that
 * such bodies are rebuilt with Node's FormData/File (same fields, same file name and bytes).
 *
 * Install it AFTER `server.listen()` and remove it BEFORE `server.close()`.
 */
export function installFormDataShim(): () => void {
  const original = globalThis.fetch;
  let NodeFormData: typeof FormData | null = null;

  const nodeFormData = async (): Promise<typeof FormData> => {
    if (!NodeFormData) {
      // Response is Node's (jsdom has none), so this yields undici's FormData class.
      const sample = await new Response('a=1', {
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
      }).formData();
      NodeFormData = sample.constructor as typeof FormData;
    }
    return NodeFormData;
  };

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.body instanceof FormData) {
      const Ctor = await nodeFormData();
      const body = new Ctor();
      for (const [name, value] of init.body.entries()) {
        if (typeof value === 'string') {
          body.append(name, value);
        } else {
          const bytes = await value.arrayBuffer();
          body.append(
            name,
            new NodeFile([bytes], value.name, { type: value.type }) as unknown as Blob,
          );
        }
      }
      return original(input, { ...init, body });
    }
    return original(input, init);
  };

  return () => {
    globalThis.fetch = original;
  };
}
