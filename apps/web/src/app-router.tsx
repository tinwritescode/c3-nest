import { type ApiClient, ApiProvider } from '@c3/web-data-access/api-client';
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
}

interface AppRouterOptions extends RouterContext {
  /** Tests pass a memory history; the app uses the address bar. */
  readonly history?: RouterHistory;
}

/** The routes with the app's defaults. `router.tsx` adds what only a running server provides. */
export function createAppRouter({ api, queryClient, auth, ...options }: AppRouterOptions) {
  return createRouter({
    ...options,
    routeTree,
    rewrite: localeRewrite,
    context: { api, queryClient, auth },
    defaultErrorComponent: RouteError,
    defaultNotFoundComponent: NotFound,
    defaultPreload: 'intent',
    // Query decides what is stale, for preloading too.
    defaultPreloadStaleTime: 0,
    scrollRestoration: true,
    Wrap: ({ children }) => <ApiProvider client={api}>{children}</ApiProvider>,
  });
}
