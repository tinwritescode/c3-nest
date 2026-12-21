import { QueryClient } from '@tanstack/react-query';

import { trackRateLimits } from './rate-limit';
import { retryDelay, shouldRetry } from './retry-policy';

const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;

/**
 * The one place that sets query defaults. A query that overrides one says why, next to the override.
 * Make one per browser tab, and one per request on the server.
 */
export function createQueryClient(): QueryClient {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30 * SECOND_MS,
        gcTime: 5 * MINUTE_MS,
        refetchOnWindowFocus: true,
        retry: shouldRetry,
        retryDelay,
      },
    },
  });
  trackRateLimits(queryClient);
  return queryClient;
}
