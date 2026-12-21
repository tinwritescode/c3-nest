import { createApiClient } from '@c3/web-data-access/api-client';
import { apiFailure } from '@c3/web-data-access/errors';
import type { QueryCachePersistence } from '@c3/web-data-access/persister';
import { createQueryClient } from '@c3/web-data-access/query-client';
import { onlineManager } from '@tanstack/react-query';
import type { AnyRouter } from '@tanstack/react-router';
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query';
import { getGlobalStartContext } from '@tanstack/react-start';

import { serverApiConfig } from './api/server-config';
import { createAppRouter } from './app-router';
import { accessToken } from './auth/access-token';
import { authMode, receiveAuthMode } from './auth/auth-mode';
import { handleUnauthorizedSession } from './auth/route-guard';
import { createAppAuthSession } from './auth/session';
import { publicEnv, receivePublicEnv } from './env/public-env';
import { authModeSchema, publicEnvSchema } from './env/schema';
import { createAppFeatureFlags, createAppFeatureFlagsProvider } from './flags/feature-flags';
import { observeBrowser } from './observability/browser';
import { reportError } from './observability/report-error';
import { saveRuntimeConfig } from './offline/runtime-config';

/** On the server the router turns a loader's error into a page and tells nobody. */
function reportLoaderErrors(router: AnyRouter): void {
  for (const { status, error } of router.state.matches) {
    if (status === 'error' && apiFailure(error) === undefined) {
      reportError(error);
    }
  }
}

interface ConfiguredRouterOptions {
  /** Provided when booting from the static offline shell without SSR dehydration. */
  readonly initialApiBaseUrl?: string;
}

export interface ConfiguredRouter {
  readonly router: ReturnType<typeof createAppRouter>;
  readonly persistenceReady: Promise<QueryCachePersistence | undefined>;
}

/**
 * Builds the configured router, API client, QueryClient, and (in the browser) lazy-loaded
 * IndexedDB query cache persistence. Shared by SSR/hydration (`getRouter`) and offline shell boot.
 */
export function createConfiguredRouter({
  initialApiBaseUrl,
}: ConfiguredRouterOptions = {}): ConfiguredRouter {
  const auth = createAppAuthSession();
  const api = createApiClient({
    accessToken: () => accessToken(),
    ...(initialApiBaseUrl === undefined ? {} : { baseUrl: initialApiBaseUrl }),
  });
  const flags = createAppFeatureFlags();
  if (initialApiBaseUrl !== undefined) {
    flags.setProvider(createAppFeatureFlagsProvider(publicEnv()));
  }
  let router: ReturnType<typeof createAppRouter> | undefined;
  const queryClient = createQueryClient({
    reportError,
    onUnauthorized: () => {
      if (import.meta.env.SSR || router === undefined) {
        return;
      }
      handleUnauthorizedSession({ router, queryClient, auth });
    },
  });
  router = createAppRouter({ api, queryClient, auth, flags, reportError });

  if (!import.meta.env.SSR && typeof navigator !== 'undefined') {
    // TanStack Query's onlineManager defaults to true even when booting an offline shell reload.
    onlineManager.setOnline(navigator.onLine);
  }

  // Load offline mutation defaults and IndexedDB persistence outside the initial route entry chunk
  // to stay under route budgets; register defaults before hydrating paused mutations.
  const persistenceReady: Promise<QueryCachePersistence | undefined> = import.meta.env.SSR
    ? Promise.resolve(undefined)
    : Promise.all([
        import('@c3/web-data-access/offline-mutations'),
        import('@c3/web-data-access/persister'),
      ]).then(
        ([
          { registerOfflineNoteMutations },
          { attachQueryCachePersistence, createIndexedDbPersister },
        ]) => {
          registerOfflineNoteMutations(queryClient, api);
          return attachQueryCachePersistence({
            queryClient,
            persister: createIndexedDbPersister(),
          });
        },
      );

  if (import.meta.env.SSR) {
    api.setConfig(serverApiConfig());
    flags.setProvider(createAppFeatureFlagsProvider(publicEnv()));
    const { nonce } = getGlobalStartContext() ?? {};
    // In the browser the router reads the nonce from the page.
    router.update({ ...router.options, ssr: nonce === undefined ? {} : { nonce } });
  }
  router.update({
    ...router.options,
    dehydrate: () => {
      reportLoaderErrors(router);
      return { publicEnv: publicEnv(), authMode: authMode() };
    },
    // Runs before the first render and before the cached queries arrive, whose keys hold the API URL.
    hydrate: (dehydrated) => {
      const env = publicEnvSchema.parse(dehydrated['publicEnv']);
      const mode = authModeSchema.parse(dehydrated['authMode']);
      receivePublicEnv(env);
      receiveAuthMode(mode);
      api.setConfig({ baseUrl: env.PUBLIC_API_URL });
      flags.setProvider(createAppFeatureFlagsProvider(env));
      saveRuntimeConfig({ publicEnv: env, authMode: mode });
      observeBrowser({ env, router });
    },
  });
  setupRouterSsrQueryIntegration({ router, queryClient });
  return { router, persistenceReady };
}

/** TanStack Start calls this once per tab in the browser, and once per request on the server. */
export function getRouter() {
  return createConfiguredRouter().router;
}
