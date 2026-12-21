import type { QueryClient } from '@tanstack/react-query';

import { type ApiClient, createApiClient } from '../api-client';
import {
  createFeatureFlagClient,
  type FeatureFlagClient,
  type FeatureFlagOverrides,
} from '../feature-flags';
import { registerOfflineNoteMutations } from '../offline-mutations';
import { createQueryClient } from '../query-client';

import { API_URL } from './api-test';

let nextTestFlagDomain = 0;

export interface TestClientOptions {
  /** `real` waits between retries as the app does. By default a test does not wait. */
  readonly retryDelay?: 'none' | 'real';
  /** What the app does with errors worth a look. By default a test ignores them. */
  readonly reportError?: (error: unknown) => void;
  /** Override the Bearer token provider in tests. Defaults to a signed-in test token. */
  readonly accessToken?: () => Promise<string | undefined>;
  /** Called when any query or mutation fails with 401 Unauthorized. */
  readonly onUnauthorized?: () => void;
  /** Override OpenFeature flags for this test render. */
  readonly flags?: FeatureFlagOverrides;
}

interface TestClients {
  readonly api: ApiClient;
  readonly queryClient: QueryClient;
  readonly flags: FeatureFlagClient;
}

/** The app's own clients, signed in and pointed at MSW. */
export function createTestClients({
  retryDelay = 'none',
  reportError = () => {},
  accessToken = () => Promise.resolve('test-token'),
  onUnauthorized,
  flags: flagOverrides,
}: TestClientOptions = {}): TestClients {
  const api = createApiClient({
    baseUrl: API_URL,
    accessToken,
  });
  const queryClient = createQueryClient({
    reportError,
    ...(onUnauthorized === undefined ? {} : { onUnauthorized }),
  });
  if (retryDelay === 'none') {
    const { queries, ...defaults } = queryClient.getDefaultOptions();
    queryClient.setDefaultOptions({ ...defaults, queries: { ...queries, retryDelay: 0 } });
  }
  registerOfflineNoteMutations(queryClient, api);
  nextTestFlagDomain += 1;
  const flags = createFeatureFlagClient({
    domain: `c3-test-${nextTestFlagDomain}`,
    ...(flagOverrides === undefined ? {} : { flags: flagOverrides }),
  });
  return { api, queryClient, flags };
}
