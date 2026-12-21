import { z } from 'zod';

const STACK_VARIABLE = 'C3_E2E_STACK';

const databaseEnvSchema = z.object({
  TEST_DATABASE_URL: z.string({
    error: 'Set TEST_DATABASE_URL to a PostgreSQL 16 server whose user may create databases.',
  }),
});

/** What the tests need to know about the running stack. */
const stackSchema = z.object({
  apiUrl: z.url(),
  webUrl: z.url(),
  databaseUrl: z.string(),
  jwtSecret: z.string(),
});

export type StackInfo = z.infer<typeof stackSchema>;

export function isCi(): boolean {
  return Boolean(process.env['CI']);
}

/** The server to create a database on. The run never touches the database this URL names. */
export function databaseServerUrl(): string {
  return databaseEnvSchema.parse(process.env).TEST_DATABASE_URL;
}

/** What a child process needs from this one. The rest stays behind, so your shell cannot change a run. */
export function childProcessBasics(): Record<string, string> {
  const { PATH = '', HOME = '' } = process.env;
  return { PATH, HOME };
}

/** Playwright hands the environment of the global setup to its workers. */
export function publishStack(stack: StackInfo): void {
  process.env[STACK_VARIABLE] = JSON.stringify(stack);
}

export function runningStack(): StackInfo {
  const value = process.env[STACK_VARIABLE];
  if (value === undefined) {
    throw new Error('the stack is not running: start the tests with `bunx nx run web-e2e:e2e`');
  }
  return stackSchema.parse(JSON.parse(value));
}
