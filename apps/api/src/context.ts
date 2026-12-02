import type { AppConfig } from './config.ts';
import type { Database, Db } from './db/client.ts';
import type { MediaLibrary } from './media/library.ts';
import type { MediaSyncService } from './media/sync.ts';

/** Services shared by every route module. */
export interface AppContext {
  config: AppConfig;
  database: Database;
  db: Db;
  library: MediaLibrary;
  mediaSync: MediaSyncService;
  /** HMAC key for admin session tokens. */
  signingKey: Buffer;
}
