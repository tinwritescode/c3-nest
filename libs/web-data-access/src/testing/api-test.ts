import { http, HttpResponse } from 'msw';
import { setupWorker } from 'msw/browser';
import { test as baseTest } from 'vitest';

/** Where the API lives in component tests. Nothing listens there; MSW answers. */
export const API_URL = 'http://api.test';

/**
 * Vitest's `test` with `api`, the network boundary: `api.use(handleListNotes({ body }))` says what
 * the API answers. A test that calls the API without a handler fails and names the request.
 */
export const test = baseTest
  // oxlint-disable-next-line eslint/no-empty-pattern -- Vitest reads which fixtures this one needs
  .extend('worker', { scope: 'file' }, async ({}, { onCleanup }) => {
    const worker = setupWorker();
    // Vite's own requests go through.
    await worker.start({ quiet: true, onUnhandledFrame: 'bypass' });
    onCleanup(async () => {
      await worker.stop();
    });
    return worker;
  })
  .extend('api', { auto: true }, ({ worker }, { onCleanup }) => {
    const unhandled = new Set<string>();
    worker.resetHandlers(
      http.all(`${API_URL}/*`, ({ request }) => {
        unhandled.add(`${request.method} ${request.url}`);
        return HttpResponse.error();
      }),
    );
    onCleanup(() => {
      if (unhandled.size > 0) {
        throw new Error(`no MSW handler for ${[...unhandled].join(', ')}`);
      }
    });
    return worker;
  });
