import { createServer } from 'node:net';

import { expect, seedNotes, test } from '../harness';
import { startApi } from '../stack/api';
import { startWeb } from '../stack/web';

/** A port nothing listens on, for an API that starts later. */
function freePort(): Promise<number> {
  const server = createServer();
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => {
        if (address === null || typeof address === 'string') {
          reject(new Error('the system gave no port'));
        } else {
          resolve(address.port);
        }
      });
    });
  });
}

test('with the API down, the Owner sees a request id and can try again', async ({
  openDevice,
  owner,
  stack,
}) => {
  await seedNotes(owner, [{ title: 'Groceries' }]);
  const port = await freePort();
  const web = await startWeb({
    apiUrl: `http://127.0.0.1:${port}`,
    jwtSecret: stack.jwtSecret,
    name: 'web-api-down',
  });
  try {
    const page = await openDevice({ baseURL: web.address });
    const response = await page.goto('/notes');

    expect(response?.status()).toBe(500);
    await expect(
      page.getByRole('heading', { name: 'We could not reach the server' }),
    ).toBeVisible();
    await expect(page.getByText(/^Request id: [\w-]{36}$/)).toBeVisible();

    const api = await startApi({ ...stack, port, name: 'api-back-up' });
    try {
      await page.getByRole('button', { name: 'Try again' }).click();
      await expect(page.getByText('Groceries')).toBeVisible();
    } finally {
      await api.stop();
    }
  } finally {
    await web.stop();
  }
});
