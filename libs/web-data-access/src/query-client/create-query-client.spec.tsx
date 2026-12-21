import { handleListNotes, problemResponse } from '@c3/api-contract/msw';
import { listNotesOptions } from '@c3/api-contract/react-query';
import { useQuery } from '@tanstack/react-query';
import { HttpResponse } from 'msw';
import { afterEach, expect, vi } from 'vitest';

import { useApiClient } from '../api-client';
import { apiFailure } from '../errors';
import { aNote, aNotePage, renderWithApi, test } from '../testing';

const detail = 'what the API said';
const PROBLEMS = {
  401: { title: 'Unauthorized', status: 401, detail },
  404: { title: 'Not Found', status: 404, detail },
  429: { title: 'Too Many Requests', status: 429, detail },
  503: { title: 'Service Unavailable', status: 503, detail },
} as const;

function Titles() {
  const { data, error } = useQuery(listNotesOptions({ client: useApiClient() }));
  if (error) {
    return <p>failed: {apiFailure(error)?.kind}</p>;
  }
  return <p>{data?.items.map(({ title }) => title).join(', ')}</p>;
}

const unavailable = () => problemResponse(PROBLEMS[503]);
const groceries = () => HttpResponse.json(aNotePage([aNote({ title: 'Groceries' })]));

const returnToTab = () => document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));

/** An API that gives these answers in turn, then the Notes. */
function answersFirst(...answers: ReadonlyArray<() => Response>) {
  const queue = [...answers];
  return handleListNotes(() => (queue.shift() ?? groceries)());
}

afterEach(() => {
  vi.useRealTimers();
});

test.for([
  ['a 503', unavailable],
  ['no answer', () => HttpResponse.error()],
  ['a 408', () => HttpResponse.text('Request Timeout', { status: 408 })],
] as const)('recovers when %s happens three times', async ([, answer], { api }) => {
  api.use(answersFirst(answer, answer, answer));
  const screen = await renderWithApi(<Titles />);
  await expect.element(screen.getByText('Groceries')).toBeVisible();
});

test('gives up after the third retry', async ({ api }) => {
  api.use(answersFirst(unavailable, unavailable, unavailable, unavailable));
  const screen = await renderWithApi(<Titles />);
  await expect.element(screen.getByText('failed: server')).toBeVisible();
});

test('does not ask again after a 404', async ({ api }) => {
  api.use(answersFirst(() => problemResponse(PROBLEMS[404])));
  const screen = await renderWithApi(<Titles />);
  await expect.element(screen.getByText('failed: not-found')).toBeVisible();
});

test('notifies onUnauthorized on a 401 without retrying', async ({ api }) => {
  const onUnauthorized = vi.fn<() => void>();
  api.use(answersFirst(() => problemResponse(PROBLEMS[401])));
  const screen = await renderWithApi(<Titles />, { onUnauthorized });
  await expect.element(screen.getByText('failed: unauthorized')).toBeVisible();
  expect(onUnauthorized).toHaveBeenCalledTimes(1);
});

test('waits as long as a 429 asks for', async ({ api }) => {
  api.use(answersFirst(() => problemResponse(PROBLEMS[429], { 'Retry-After': '1' })));
  const start = performance.now();
  const screen = await renderWithApi(<Titles />, { retryDelay: 'real' });
  await expect.element(screen.getByText('Groceries')).toBeVisible();
  expect(performance.now() - start).toBeGreaterThanOrEqual(1000);
});

test('asks again when the Owner returns to the tab after 30 seconds, not before', async ({
  api,
}) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  api.use(answersFirst(groceries, () => HttpResponse.json(aNotePage([aNote({ title: 'New' })]))));
  const screen = await renderWithApi(<Titles />);
  await expect.element(screen.getByText('Groceries')).toBeVisible();

  vi.setSystemTime(Date.now() + 29_000);
  returnToTab();
  await new Promise((resolve) => {
    setTimeout(resolve, 200);
  });
  await expect.element(screen.getByText('Groceries')).toBeVisible();

  vi.setSystemTime(Date.now() + 2000);
  returnToTab();
  await expect.element(screen.getByText('New')).toBeVisible();
});
