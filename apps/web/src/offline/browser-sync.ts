import {
  attachQueryCachePersistence,
  createIndexedDbPersister,
  type QueryCachePersistence,
} from '@c3/web-data-access/persister';
import { attachQueryCacheTabSync } from '@c3/web-data-access/tab-sync';

import { type AuthTabSyncTarget, createAuthTabSync } from '../auth/auth-tab-sync';
import type { AuthTabSync } from '../auth/auth-tab-sync-types';

export interface BrowserSyncHandles {
  readonly persistence: QueryCachePersistence;
  readonly authSync: AuthTabSync;
}

/** Attaches IndexedDB persistence and cross-tab auth/query sync in a single lazy browser chunk. */
export function attachBrowserSync(
  target: AuthTabSyncTarget,
  pending?: 'signed-in' | 'signed-out',
): BrowserSyncHandles {
  const persistence = attachQueryCachePersistence({
    queryClient: target.queryClient,
    persister: createIndexedDbPersister(),
  });
  const authController = createAuthTabSync();
  authController.attach(target);
  const querySync = attachQueryCacheTabSync({ queryClient: target.queryClient });

  if (pending === 'signed-in') {
    authController.notifySignedIn();
  } else if (pending === 'signed-out') {
    authController.notifySignedOut();
  }

  return {
    persistence,
    authSync: {
      notifySignedIn: authController.notifySignedIn,
      notifySignedOut: authController.notifySignedOut,
      dispose: () => {
        authController.dispose();
        querySync.dispose();
      },
    },
  };
}
