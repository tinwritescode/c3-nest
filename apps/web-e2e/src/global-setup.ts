import { publishStack } from './env/env';
import { startStack } from './stack';

/** Playwright calls the returned function after the last test. */
export default async function globalSetup(): Promise<() => Promise<void>> {
  const { info, stop } = await startStack();
  publishStack(info);
  return stop;
}
