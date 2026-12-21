import {
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
  test as base,
} from '@playwright/test';

import { runningStack, type StackInfo } from '../env/env';

import { createOwner, type Owner, signIn } from './owner';

interface Fixtures {
  /** The running API, web app and database. */
  readonly stack: StackInfo;
  /** This test's own Owner. `page` is signed in as them. */
  readonly owner: Owner;
  /** Another Owner, for a test about who may see what. */
  readonly otherOwner: Owner;
  /**
   * Opens a page in a browser context of its own, signed in as this test's Owner: a second device.
   * Pass `owner: null` for a visitor who has no token yet.
   */
  readonly openDevice: (options?: DeviceOptions) => Promise<Page>;
}

interface DeviceOptions extends BrowserContextOptions {
  readonly owner?: Owner | null;
}

export { expect } from '@playwright/test';

// Playwright calls the second argument `use`; React's lint rules take that name for the hook.
export const test = base.extend<Fixtures>({
  // oxlint-disable-next-line eslint/no-empty-pattern -- Playwright reads which fixtures this one needs
  stack: async ({}, provide) => {
    await provide(runningStack());
  },
  baseURL: async ({ stack }, provide) => {
    await provide(stack.webUrl);
  },
  owner: async ({ stack }, provide) => {
    await provide(await createOwner(stack));
  },
  otherOwner: async ({ stack }, provide) => {
    await provide(await createOwner(stack));
  },
  context: async ({ context, owner, stack }, provide) => {
    await signIn(context, owner, stack.webUrl);
    await provide(context);
  },
  openDevice: async ({ browser, owner: testOwner, stack }, provide) => {
    const contexts: BrowserContext[] = [];
    await provide(async ({ owner = testOwner, baseURL = stack.webUrl, ...options } = {}) => {
      const context = await browser.newContext({ baseURL, ...options });
      contexts.push(context);
      if (owner !== null) {
        await signIn(context, owner, baseURL);
      }
      return context.newPage();
    });
    await Promise.all(contexts.map((context) => context.close()));
  },
});
