import { createTestClients, type TestClientOptions } from '@c3/web-data-access/testing';
import { setTestLocale } from '@c3/web-i18n/testing';
import { QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { Fragment } from 'react';
import { render } from 'vitest-browser-react';

import { createAppRouter } from '../app-router';
import { Route as rootRoute } from '../routes/__root';

/**
 * Renders the app's real routes at `path`, in the browser only: `renderApp('/notes')`, or
 * `renderApp('/vi/notes')` in Vietnamese.
 */
export function renderApp(path: string, options?: TestClientOptions): ReturnType<typeof render> {
  // The test page already has an <html>.
  Object.assign(rootRoute.options, { shellComponent: Fragment });
  // The memory history leaves the test page's own address as it is.
  setTestLocale({ fromPath: path });
  const { api, queryClient } = createTestClients(options);
  const history = createMemoryHistory({ initialEntries: [path] });
  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={createAppRouter({ api, queryClient, history })} />
    </QueryClientProvider>,
  );
}
