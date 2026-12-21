import { jwtVerify } from 'jose';
import { describe, expect, test } from 'vitest';

import { devTokenExpiresAt, signDevToken } from './dev-token';

const SECRET = 'a-secret-of-at-least-thirty-two-bytes';
const options = { secret: SECRET, issuer: 'c3-api', ownerId: 'owner-1', ttlSeconds: 600 };

describe('signDevToken', () => {
  test('signs what the API verifies: HS256, the issuer and the Owner as subject', async () => {
    const token = await signDevToken(options);
    const { payload } = await jwtVerify(token, new TextEncoder().encode(SECRET), {
      algorithms: ['HS256'],
      issuer: 'c3-api',
    });
    expect(payload.sub).toBe('owner-1');
  });
});

describe('devTokenExpiresAt', () => {
  test('reads when the token stops working', async () => {
    const inTenMinutes = Date.now() + 600_000;
    const expiresAt = devTokenExpiresAt(await signDevToken(options));
    expect(Math.abs(expiresAt - inTenMinutes)).toBeLessThan(2000);
  });

  test('treats anything that is not a token as expired', () => {
    expect(devTokenExpiresAt('not a token')).toBe(0);
  });
});
