import { createServer, type Server } from 'node:http';
import { text } from 'node:stream/consumers';

import { afterEach, beforeEach, expect, test } from 'vitest';

import { apiFetch } from './server-fetch';

const PUBLIC_URL = 'http://api.example:8080';

let server: Server;
let internalUrl: string;

/** Answers with what it was asked, so a test sees what reached the API. */
beforeEach(async () => {
  server = createServer((request, response) => {
    void text(request).then((body) => {
      const { method, url, headers } = request;
      response.end(JSON.stringify({ method, url, authorization: headers.authorization, body }));
    });
  });
  await new Promise<void>((listening) => {
    server.listen(0, '127.0.0.1', listening);
  });
  const address = server.address();
  if (address === null || typeof address === 'string') {
    throw new Error('the server has no port');
  }
  internalUrl = `http://127.0.0.1:${address.port}`;
});

afterEach(() => {
  server.close();
});

test('sends a request for the public address to the internal one, otherwise unchanged', async () => {
  const response = await apiFetch(internalUrl)(
    new Request(`${PUBLIC_URL}/api/v1/notes?limit=10`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token' },
      body: 'Milk and eggs',
    }),
  );

  expect(await response.json()).toEqual({
    method: 'POST',
    url: '/api/v1/notes?limit=10',
    authorization: 'Bearer token',
    body: 'Milk and eggs',
  });
});

test('uses the public address when there is no internal one', async () => {
  const response = await apiFetch(undefined)(new Request(`${internalUrl}/healthz`));

  expect(await response.json()).toMatchObject({ url: '/healthz' });
});
