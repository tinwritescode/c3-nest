import { DEV_TOKEN_COOKIE, devTokenExpiresAt } from '@c3/web-util/dev-token';
import { createServerFn } from '@tanstack/react-start';

import { devTokenForRequest } from './request.server';

const renewDevToken = createServerFn({ method: 'POST' }).handler(() => devTokenForRequest());

/** The token from the cookie; the server signs another once it has expired. */
export async function devTokenInBrowser(): Promise<string> {
  const current = readCookie(DEV_TOKEN_COOKIE);
  if (current !== undefined && devTokenExpiresAt(current) > Date.now()) {
    return current;
  }
  return renewDevToken();
}

function readCookie(name: string): string | undefined {
  const prefix = `${name}=`;
  return document.cookie
    .split('; ')
    .find((cookie) => cookie.startsWith(prefix))
    ?.slice(prefix.length);
}
