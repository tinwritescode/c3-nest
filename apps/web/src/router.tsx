import { createApiClient } from '@c3/web-data-access/api-client';
import { createQueryClient } from '@c3/web-data-access/query-client';
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query';
import { getGlobalStartContext } from '@tanstack/react-start';

import { serverApiConfig } from './api/server-config';
import { createAppRouter } from './app-router';
import { accessToken } from './auth/access-token';
import { publicEnv, receivePublicEnv } from './env/public-env';
import { publicEnvSchema } from './env/schema';

/** TanStack Start calls this once per tab in the browser, and once per request on the server. */
export function getRouter() {
  const api = createApiClient({ accessToken: () => accessToken() });
  const queryClient = createQueryClient();
  const router = createAppRouter({ api, queryClient });

  if (import.meta.env.SSR) {
    api.setConfig(serverApiConfig());
    const { nonce } = getGlobalStartContext() ?? {};
    // In the browser the router reads the nonce from the page.
    router.update({ ...router.options, ssr: nonce === undefined ? {} : { nonce } });
  }
  router.update({
    ...router.options,
    dehydrate: () => ({ publicEnv: publicEnv() }),
    // Runs before the first render and before the cached queries arrive, whose keys hold the API URL.
    hydrate: (dehydrated) => {
      const env = publicEnvSchema.parse(dehydrated['publicEnv']);
      receivePublicEnv(env);
      api.setConfig({ baseUrl: env.PUBLIC_API_URL });
    },
  });
  setupRouterSsrQueryIntegration({ router, queryClient });
  return router;
}
