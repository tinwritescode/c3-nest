import { expect, seedNotes, test } from '../harness';

test('a visitor without a token gets one, and sees the dev Owner’s Notes', async ({
  openDevice,
}) => {
  const page = await openDevice({ owner: null });
  await page.goto('/notes');
  await expect(page.getByText('No Notes yet')).toBeVisible();
});

test('the browser gets a new token when its own is gone', async ({ page, owner }) => {
  await seedNotes(owner, [{ title: 'Groceries' }]);
  await page.clock.install();
  await page.goto('/notes', { waitUntil: 'networkidle' });
  await expect(page.getByText('Groceries')).toBeVisible();

  await page.context().clearCookies();
  await page.clock.fastForward('00:31');
  await page.evaluate(() =>
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true })),
  );

  // Signed in again as the dev Owner, who has no Notes.
  await expect(page.getByText('No Notes yet')).toBeVisible();
});
