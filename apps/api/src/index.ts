import { buildApp } from './app.ts';
import { prepareDatabase } from './bootstrap.ts';
import { ConfigError, parseConfig, type AppConfig } from './config.ts';
import { createDatabase } from './db/client.ts';

const SHUTDOWN_TIMEOUT_MS = 10_000;

function loadConfig(): AppConfig {
  try {
    return parseConfig(process.env);
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
}

async function main(): Promise<void> {
  const config = loadConfig();
  const database = await createDatabase(config);
  const app = await buildApp({ config, database });

  if (config.adminMasterKey === 'change-me-please') {
    app.log.warn('ADMIN_MASTER_KEY is still the example value, change it');
  }
  app.log.info(
    {
      driver: database.kind,
      ...(database.kind === 'pglite' ? { pgliteDir: config.pgliteDir } : {}),
      mediaDir: config.mediaDir,
      mediaFiles: app.mediaLibrary.size,
    },
    'Starting',
  );

  await prepareDatabase(database, config, app.log);
  await app.listen({ port: config.port, host: config.host });

  // Background download of missing catalog files: never blocks startup.
  if (config.mediaSyncOnBoot) app.mediaSync.start();

  let shuttingDown = false;
  const shutdown = async (signal: NodeJS.Signals) => {
    // Ctrl+C under `tsx watch` delivers SIGINT twice (terminal + relay): ignore repeats, the
    // timeout below still guarantees the process ends.
    if (shuttingDown) return;
    shuttingDown = true;
    app.log.info({ signal }, 'Shutting down');
    setTimeout(() => {
      app.log.error('Shutdown timed out');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS).unref();
    try {
      await app.close();
      await database.close();
      process.exit(0);
    } catch (error) {
      app.log.error({ err: error }, 'Error during shutdown');
      process.exit(1);
    }
  };
  process.on('SIGINT', (signal) => void shutdown(signal));
  process.on('SIGTERM', (signal) => void shutdown(signal));
}

main().catch((error: unknown) => {
  console.error('Fatal error during startup', error);
  process.exit(1);
});
