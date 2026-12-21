import { createTestClients, test } from '@c3/web-data-access/testing';
import { setTestLocale } from '@c3/web-i18n/testing';
import { expect } from 'vitest';
import { z } from 'zod';

import { createAppRouter } from '../app-router';

import { notePreview } from './page-head';

const metaTagSchema = z.object({
  title: z.string().optional(),
  name: z.string().optional(),
  property: z.string().optional(),
  content: z.string().optional(),
});

const headResultSchema = z.object({
  meta: z.array(metaTagSchema.optional()).optional(),
});

const routeWithOptionsSchema = z.object({
  options: z
    .object({
      component: z.unknown().optional(),
      head: z.function({ input: [z.unknown()], output: z.unknown() }).optional(),
    })
    .optional(),
});

test('every page route sets a title and preview metadata', () => {
  setTestLocale('en');
  const { routesByPath } = createAppRouter(createTestClients());
  const entries: ReadonlyArray<readonly [string, unknown]> = Object.entries(routesByPath);
  const pageRoutes = entries
    .map(([path, route]) => [path, routeWithOptionsSchema.safeParse(route).data?.options] as const)
    .filter(([, options]) => options?.component !== undefined);

  expect(pageRoutes.length).toBeGreaterThan(0);

  for (const [path, options] of pageRoutes) {
    expect(options?.head, `${path} must define head()`).toBeTypeOf('function');
    const parsed = headResultSchema.parse(
      options?.head?.({
        loaderData: undefined,
        match: { search: {} },
      }),
    );
    const meta = (parsed.meta ?? []).filter((tag) => tag !== undefined);

    expect(
      meta.some((tag) => typeof tag.title === 'string' && tag.title.length > 0),
      `${path} must set a page title`,
    ).toBe(true);
    expect(
      meta.some((tag) => tag.name === 'description' && Boolean(tag.content)),
      `${path} must set a meta description`,
    ).toBe(true);
    expect(
      meta.some((tag) => tag.property === 'og:title' && Boolean(tag.content)),
      `${path} must set og:title`,
    ).toBe(true);
    expect(
      meta.some((tag) => tag.property === 'og:description' && Boolean(tag.content)),
      `${path} must set og:description`,
    ).toBe(true);
  }
});

test('notePreview collapses whitespace and truncates long Note bodies', () => {
  expect(notePreview('')).toBe('');
  expect(notePreview('  hello\n\tworld  ')).toBe('hello world');

  const longBody = 'word '.repeat(50);
  const preview = notePreview(longBody);
  expect(preview.length).toBeLessThanOrEqual(160);
  expect(preview.endsWith('…')).toBe(true);
});
