import { DEV_TOKEN_COOKIE, devTokenExpiresAt, signDevToken } from '@c3/web-util/dev-token';
import { getCookie, setCookie } from '@tanstack/react-start/server';

import { serverEnv } from '../../env/env.server';

const TTL_SECONDS = 60 * 60;

/** The token the browser sent, or a new one for `DEV_OWNER_ID` that the response hands to it. */
export async function devTokenForRequest(): Promise<string> {
  const current = getCookie(DEV_TOKEN_COOKIE);
  if (current !== undefined && devTokenExpiresAt(current) > Date.now()) {
    return current;
  }
  const { JWT_SECRET, JWT_ISSUER, DEV_OWNER_ID } = serverEnv();
  const token = await signDevToken({
    secret: JWT_SECRET,
    issuer: JWT_ISSUER,
    ownerId: DEV_OWNER_ID,
    ttlSeconds: TTL_SECONDS,
  });
  setCookie(DEV_TOKEN_COOKIE, token, { path: '/', sameSite: 'lax', maxAge: TTL_SECONDS });
  return token;
}
