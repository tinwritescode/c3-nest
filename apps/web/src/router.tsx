import { createApiClient } from '@c3/web-data-access/api-client';
import { apiFailure } from '@c3/web-data-access/errors';
import { createQueryClient } from '@c3/web-data-access/query-client';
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

/** On the server the router turns a loader's error into a page and tells nobody. */
function reportLoaderErrors(router: AnyRouter): void {
  for (const { status, error } of router.state.matches) {
    if (status === 'error' && apiFailure(error) === undefined) {
      reportError(error);
    }
  }
}

/** TanStack Start calls this once per tab in the browser, and once per request on the server. */
export function getRouter() {
  const auth = createAppAuthSession();
  const api = createApiClient({ accessToken: () => accessToken() });
  const flags = createAppFeatureFlags();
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
      observeBrowser({ env, router });
    },
  });
  setupRouterSsrQueryIntegration({ router, queryClient });
  return router;
}
