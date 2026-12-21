import { randomBytes } from 'node:crypto';

import { databaseServerUrl, type StackInfo } from '../env/env';

import { startApi } from './api';
import { createDatabase } from './database';
import { startGoEngine } from './go-engine';
import { startWeb } from './web';

export interface Stack {
  readonly info: StackInfo;
  readonly stop: () => Promise<void>;
}

/**
 * Boots an empty database, the Go engine worker, the API and the web app, each on a port the system
 * chose. Runs in several worktrees never meet.
 */
export async function startStack(): Promise<Stack> {
  const cleanups: Array<() => Promise<void>> = [];
  const stop = async () => {
    // Last started, first stopped. One failure does not leave the rest running.
    const failures: unknown[] = [];
    for (const cleanup of cleanups.splice(0).toReversed()) {
      await cleanup().catch((error: unknown) => failures.push(error));
    }
    if (failures.length > 0) {
      throw new AggregateError(failures, 'the stack did not stop cleanly');
    }
  };

  try {
    const jwtSecret = randomBytes(32).toString('hex');
    const goEngineSecret = randomBytes(32).toString('hex');
    const database = await createDatabase(databaseServerUrl());
    cleanups.push(database.drop);
    const goEngine = await startGoEngine({
      databaseUrl: database.url,
      internalSecret: goEngineSecret,
    });
    cleanups.push(goEngine.stop);
    const api = await startApi({
      databaseUrl: database.url,
      jwtSecret,
      env: {
        GO_ENGINE_URL: goEngine.address,
        GO_ENGINE_INTERNAL_SECRET: goEngineSecret,
      },
    });
    cleanups.push(api.stop);
    const web = await startWeb({ apiUrl: api.address, jwtSecret });
    cleanups.push(web.stop);
    const info = {
      apiUrl: api.address,
      webUrl: web.address,
      databaseUrl: database.url,
      jwtSecret,
    };
    return { info, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}
