import { type ApiClient, ApiProvider } from '@c3/web-data-access/api-client';
import { type FeatureFlagClient, FeatureFlagProvider } from '@c3/web-data-access/feature-flags';
import { localeRewrite } from '@c3/web-i18n';
import type { QueryClient } from '@tanstack/react-query';
import { createRouter, type RouterHistory } from '@tanstack/react-router';

import type { AuthSession } from './auth/session-types';
import { NotFound } from './errors/not-found';
import { RouteError } from './errors/route-error';
import { routeTree } from './generated/route-tree.gen';

/** What every route's loader gets as `context`. */
export interface RouterContext {
  readonly api: ApiClient;
  readonly queryClient: QueryClient;
  readonly auth: AuthSession;
  readonly flags: FeatureFlagClient;
}

interface AppRouterOptions extends RouterContext {
  /** Tests pass a memory history; the app uses the address bar. */
  readonly history?: RouterHistory;
}

/**
 * Delay before a route's `pendingComponent` mounts, and the shortest time it stays once shown.
 * Fast responses never flash a skeleton; slow ones transition steadily.
 */
export const DEFAULT_PENDING_MS = 200;
export const DEFAULT_PENDING_MIN_MS = 300;

/** The routes with the app's defaults. `router.tsx` adds what only a running server provides. */
export function createAppRouter({ api, queryClient, auth, flags, ...options }: AppRouterOptions) {
  return createRouter({
    ...options,
    routeTree,
    rewrite: localeRewrite,
    context: { api, queryClient, auth, flags },
    defaultErrorComponent: RouteError,
    defaultNotFoundComponent: NotFound,
    defaultPendingMs: DEFAULT_PENDING_MS,
    defaultPendingMinMs: DEFAULT_PENDING_MIN_MS,
    defaultPreload: 'intent',
    // Query decides what is stale, for preloading too.
    defaultPreloadStaleTime: 0,
    scrollRestoration: true,
    Wrap: ({ children }) => (
      <FeatureFlagProvider client={flags}>
        <ApiProvider client={api}>{children}</ApiProvider>
      </FeatureFlagProvider>
    ),
  });
}
