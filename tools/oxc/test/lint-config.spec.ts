import { describe, expect, test } from 'bun:test';
import { resolve } from 'node:path';

import { z } from 'zod';

const REPO_ROOT = resolve(import.meta.dir, '../../..');
const FIXTURES = 'tools/oxc/test/fixtures';

const oxlintReport = z.object({ diagnostics: z.array(z.object({ code: z.string() })) });
const eslintReport = z.array(
  z.object({ messages: z.array(z.object({ ruleId: z.string().nullable() })) }),
);

async function run(args: readonly string[]): Promise<unknown> {
  const proc = Bun.spawn(['bunx', ...args], { cwd: REPO_ROOT, stdout: 'pipe', stderr: 'pipe' });
  const [out, err] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);
  await proc.exited;
  if (!out.trim()) {
    throw new Error(`${args.join(' ')} printed no report: ${err}`);
  }
  return JSON.parse(out);
}

/** Rules oxlint reports for a fixture under the repo's own config, as `plugin(rule)`. */
async function oxlint(fixture: string): Promise<string[]> {
  const report = oxlintReport.parse(
    await run(['oxlint', '--no-ignore=config', '--format=json', `${FIXTURES}/${fixture}`]),
  );
  return report.diagnostics.map((diagnostic) => diagnostic.code);
}

async function eslint(fixture: string): Promise<(string | null)[]> {
  const report = eslintReport.parse(
    await run(['eslint', '--no-ignore', '--format=json', `${FIXTURES}/${fixture}`]),
  );
  return report.flatMap((file) => file.messages.map((message) => message.ruleId));
}

describe('repo oxlint config', () => {
  test.each([
    ['type-aware rules', 'type-aware.ts', 'typescript(no-floating-promises)'],
    ['type-aware rules', 'type-aware.ts', 'typescript(no-unsafe-return)'],
    ['TypeScript rules', 'type-aware.ts', 'typescript(no-explicit-any)'],
    ['React rules', 'react.tsx', 'react(jsx-key)'],
    ['React Hooks rules', 'react.tsx', 'react-hooks(rules-of-hooks)'],
    ['React Compiler rules', 'react.tsx', 'react(immutability)'],
    ['JSX a11y rules', 'react.tsx', 'jsx-a11y(alt-text)'],
    ['import rules', 'self-import.ts', 'import(no-self-import)'],
    ['promise rules', 'promise.ts', 'promise(param-names)'],
    ['Vitest rules', 'focused-test.ts', 'vitest(no-focused-tests)'],
    ['TanStack Query plugin', 'tanstack-query.tsx', '@tanstack/query(exhaustive-deps)'],
    [
      'TanStack Router plugin',
      'tanstack-router.tsx',
      '@tanstack/router(create-route-property-order)',
    ],
    ['local rules', 'disable-without-reason.ts', 'c3(require-disable-reason)'],
    ['local rules', 'hand-written-contract.ts', 'c3(no-hand-written-contract)'],
    ['Nx module boundaries', 'module-boundaries.ts', '@nx(enforce-module-boundaries)'],
  ])('%s report %s as %s', async (_name, fixture, rule) => {
    expect(await oxlint(fixture)).toContain(rule);
  });
});

describe('ESLint fallback config', () => {
  test.each([
    ['tanstack-query.tsx', '@tanstack/query/no-void-query-fn'],
    ['tanstack-router.tsx', '@tanstack/router/prefer-structural-sharing'],
  ])('reports only the type-aware TanStack rule in %s', async (fixture, rule) => {
    expect(await eslint(fixture)).toEqual([rule]);
  });
});
