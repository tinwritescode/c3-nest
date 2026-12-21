import { handleListNotes, problemResponse } from '@c3/api-contract/msw';
import { aNote, aNotePage, test } from '@c3/web-data-access/testing';
import { HttpResponse } from 'msw';
import { expect } from 'vitest';

import { renderApp } from '../testing/render-app';

const unavailable = { title: 'Service Unavailable', status: 503, detail: 'no database' } as const;
const groceries = aNotePage([aNote({ title: 'Groceries' })]);

test('a 5xx shows the request id to report, and nothing the API said', async ({ api }) => {
  api.use(handleListNotes(() => problemResponse(unavailable, { 'X-Request-Id': 'req-42' })));
  const screen = await renderApp('/notes');
  await expect.element(screen.getByRole('alert')).toMatchTextContent(/went wrong on our side/);
  await expect.element(screen.getByText('Request id: req-42')).toBeVisible();
  await expect.element(screen.getByText('no database')).not.toBeInTheDocument();
});

test('no answer at all shows the id the request was sent with', async ({ api }) => {
  api.use(handleListNotes(() => HttpResponse.error()));
  const screen = await renderApp('/notes');
  await expect.element(screen.getByRole('alert')).toMatchTextContent(/could not reach the server/);
  await expect.element(screen.getByText(/^Request id: [\w-]{36}$/)).toBeVisible();
});

test('"Try again" says it is trying, then shows the page', async ({ api }) => {
  api.use(handleListNotes(() => problemResponse(unavailable)));
  const screen = await renderApp('/notes');
  const button = screen.getByRole('button', { name: 'Try again' });
  await expect.element(button).toBeEnabled();

  const answer = Promise.withResolvers<Response>();
  api.use(handleListNotes(() => answer.promise));
  await button.click();
  await expect.element(screen.getByRole('button', { name: 'Trying again…' })).toBeDisabled();

  answer.resolve(HttpResponse.json(groceries));
  await expect.element(screen.getByRole('heading', { name: 'Groceries' })).toBeVisible();
});
