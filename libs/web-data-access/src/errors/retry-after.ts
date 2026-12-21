import { responseHeader } from '@c3/api-contract';

const DEFAULT_MS = 1000;

/** `Retry-After` holds seconds from the API, and may hold an HTTP date from a proxy. */
export function retryAfterMs(response: Response): number {
  const value = responseHeader(response, 'Retry-After');
  if (value === null) {
    return DEFAULT_MS;
  }
  const seconds = Number(value);
  const wait = Number.isNaN(seconds) ? Date.parse(value) - Date.now() : seconds * 1000;
  return Number.isNaN(wait) ? DEFAULT_MS : Math.max(0, wait);
}
