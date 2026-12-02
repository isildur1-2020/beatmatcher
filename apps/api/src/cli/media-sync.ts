/**
 * One-shot media sync: downloads every missing catalog file into MEDIA_DIR and exits.
 *   pnpm --filter @beatmatcher/api media:sync      (from sources)
 *   node dist/media-sync.mjs                       (from the build)
 * With PGlite, stop the API first: an embedded database can only be opened by one process.
 * (While the API runs, use POST /api/admin/media/sync instead.)
 */
import { prepareDatabase } from '../bootstrap.ts';
import { ConfigError, parseConfig } from '../config.ts';
import { createDatabase } from '../db/client.ts';
import type { Logger } from '../logger.ts';
import { MediaLibrary } from '../media/library.ts';
import { MediaSyncService } from '../media/sync.ts';
import { createDbMediaSyncStore } from '../services/media.ts';

const format = (obj: object, msg?: string) => {
  const details = Object.keys(obj).length > 0 ? ` ${JSON.stringify(obj)}` : '';
  return `${msg ?? ''}${details}`;
};

const consoleLogger: Logger = {
  debug: () => {},
  info: (obj, msg) => console.info(format(obj, msg)),
  warn: (obj, msg) => console.warn(format(obj, msg)),
  error: (obj, msg) => console.error(format(obj, msg)),
};

async function main(): Promise<number> {
  // The admin key is irrelevant here, don't force it to be configured.
  const config = parseConfig({
    ...process.env,
    ADMIN_MASTER_KEY: process.env.ADMIN_MASTER_KEY || 'unused-by-media-sync',
  });
  const database = await createDatabase(config);
  try {
    await prepareDatabase(database, config, consoleLogger);
    const library = new MediaLibrary(config.mediaDir);
    const sync = new MediaSyncService({
      library,
      store: createDbMediaSyncStore(database.db),
      logger: consoleLogger,
      onProgress: (event) => {
        if (event.type === 'start') {
          console.info(`${event.total} file(s) to download into ${config.mediaDir}`);
        } else if (event.type === 'downloaded') {
          console.info(
            `[${event.done}/${event.total}] ok     ${event.fileName} (${event.bytes} B)`,
          );
        } else if (event.type === 'failed') {
          console.info(`[${event.done}/${event.total}] FAILED ${event.fileName}: ${event.error}`);
        } else {
          console.info(`retry #${event.attempt} ${event.fileName}: ${event.error}`);
        }
      },
    });
    process.once('SIGINT', () => {
      console.info('Interrupted, stopping...');
      void sync.stop();
    });
    const summary = await sync.run();
    console.info(
      `Done: ${summary.downloaded} downloaded, ${summary.failed} failed` +
        `${summary.aborted ? ' (aborted)' : ''}; ${library.size} file(s) in ${config.mediaDir}`,
    );
    return summary.failed > 0 || summary.aborted || sync.lastError ? 1 : 0;
  } finally {
    await database.close();
  }
}

main()
  .then((code) => process.exit(code))
  .catch((error: unknown) => {
    console.error(error instanceof ConfigError ? error.message : error);
    process.exit(1);
  });
