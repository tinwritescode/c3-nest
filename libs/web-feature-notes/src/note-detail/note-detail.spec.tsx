import { handleGetNote } from '@c3/api-contract/msw';
import { aNote, renderWithApi, test } from '@c3/web-data-access/testing';
import { expect } from 'vitest';

import { NoteDetail, NoteDetailPending } from './note-detail';

const NOTE_ID = '550e8400-e29b-41d4-a716-446655440000';

test("shows a Note's title, body and version", async ({ api }) => {
  api.use(
    handleGetNote({
      body: aNote({
        id: NOTE_ID,
        title: 'Packing list',
        body: 'Passport\nCharger',
        version: 3,
      }),
    }),
  );

  const screen = await renderWithApi(<NoteDetail noteId={NOTE_ID} />);

  await expect.element(screen.getByRole('heading', { name: 'Packing list' })).toBeVisible();
  await expect.element(screen.getByText('Version 3')).toBeVisible();
  await expect.element(screen.getByText(/Passport/)).toBeVisible();
});

test('says so when a Note has no body', async ({ api }) => {
  api.use(
    handleGetNote({
      body: aNote({
        id: NOTE_ID,
        title: 'Empty note',
        body: '',
      }),
    }),
  );

  const screen = await renderWithApi(<NoteDetail noteId={NOTE_ID} />);

  await expect.element(screen.getByRole('heading', { name: 'Empty note' })).toBeVisible();
  await expect.element(screen.getByText('This Note has no body yet.')).toBeVisible();
});

test('renders the loading state for a Note', async () => {
  const screen = await renderWithApi(<NoteDetailPending />);

  await expect.element(screen.getByRole('status', { name: 'Loading Note…' })).toBeVisible();
});
