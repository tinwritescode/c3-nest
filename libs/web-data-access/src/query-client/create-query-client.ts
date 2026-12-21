import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';

import { isReportable } from '../errors';

import { retryDelay, shouldRetry } from './retry-policy';

const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;

interface QueryClientOptions {
  /** Gets every failed query and mutation somebody should look at, after the last retry. */
  readonly reportError: (error: unknown) => void;
}

/**
 * The one place that sets query defaults. A query that overrides one says why, next to the override.
 * Make one per browser tab, and one per request on the server.
 */
export function createQueryClient({ reportError }: QueryClientOptions): QueryClient {
  const onError = (error: unknown): void => {
    if (isReportable(error)) {
      reportError(error);
    }
  };
  return new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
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
}
