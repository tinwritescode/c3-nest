import { QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, Suspense } from 'react';
import { render } from 'vitest-browser-react';

import { ApiProvider } from '../api-client';

import { createTestClients, type TestClientOptions } from './test-clients';

/** Renders a component with the app's own API client and query defaults. */
export function renderWithApi(
  children: ReactNode,
  options?: TestClientOptions,
): ReturnType<typeof render> {
  const { api, queryClient } = createTestClients(options);
  return render(
    <QueryClientProvider client={queryClient}>
      <ApiProvider client={api}>
        <Suspense>{children}</Suspense>
      </ApiProvider>
    </QueryClientProvider>,
  );
}
