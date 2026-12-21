import { handleListNotes } from '@c3/api-contract/msw';
import { aNote, aNotePage, renderWithApi, test } from '@c3/web-data-access/testing';
import { expectNoA11yViolations } from '@c3/web-util/a11y';
import { expect } from 'vitest';

import { NoteList } from './note-list';

test("shows the Owner's Notes", async ({ api }) => {
  api.use(
    handleListNotes({
      body: aNotePage([
        aNote({ title: 'Groceries', body: 'Milk and eggs' }),
        aNote({ title: 'Ideas', body: '' }),
      ]),
    }),
  );

  const screen = await renderWithApi(<NoteList />);

  await expect.element(screen.getByRole('listitem')).toHaveLength(2);
  await expect.element(screen.getByRole('heading', { name: 'Groceries' })).toBeVisible();
  await expect.element(screen.getByText('Milk and eggs')).toBeVisible();
  await expect.element(screen.getByRole('heading', { name: 'Ideas' })).toBeVisible();
  await expectNoA11yViolations(screen.container);
});

test('says so when the Owner has no Notes', async ({ api }) => {
  api.use(handleListNotes({ body: aNotePage([]) }));

  const screen = await renderWithApi(<NoteList />);

  await expect.element(screen.getByText('No Notes yet')).toBeVisible();
  await expect.element(screen.getByRole('list')).not.toBeInTheDocument();
  await expectNoA11yViolations(screen.container);
});
