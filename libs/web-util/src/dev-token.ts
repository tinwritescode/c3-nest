import { decodeJwt, SignJWT } from 'jose';

/** Holds the dev token, readable by the browser because the browser calls the API itself. */
export const DEV_TOKEN_COOKIE = 'c3_dev_token';

interface DevTokenOptions {
  /** The API's `JWT_SECRET`. */
  readonly secret: string;
  /** The API's `JWT_ISSUER`. */
  readonly issuer: string;
  /** Any string: the API takes the subject as the Owner's id. */
  readonly ownerId: string;
  readonly ttlSeconds: number;
}

/** Signs what the API's `local` auth provider accepts, so no Clerk account is needed. */
export function signDevToken({
  secret,
  issuer,
  ownerId,
  ttlSeconds,
}: DevTokenOptions): Promise<string> {
  return new SignJWT()
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(ownerId)
    .setIssuer(issuer)
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(new TextEncoder().encode(secret));
}

/** When the token stops working, in epoch milliseconds; 0 for something that is not a token. */
export function devTokenExpiresAt(token: string): number {
  try {
    return (decodeJwt(token).exp ?? 0) * 1000;
  } catch {
    return 0;
  }
}
