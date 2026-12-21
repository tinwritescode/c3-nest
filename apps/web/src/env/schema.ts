import { z } from 'zod';

/** A server's address, without a slash at the end. */
const origin = z.url({ protocol: /^https?$/ }).transform((url) => url.replace(/\/+$/, ''));

/** What the browser may see. The server sends it with every page, so never put a secret here. */
export const publicEnvSchema = z.object({
  /** The API's origin. Server and browser use the same one, because it is part of the query keys. */
  PUBLIC_API_URL: origin,
});

/** What only the server may see. */
export const serverEnvSchema = z.object({
  /** Where the server finds the API when that is not `PUBLIC_API_URL`, as inside Docker. */
  API_INTERNAL_URL: z
    .literal('')
    .transform(() => undefined)
    .or(origin)
    .optional(),
  /** Required, so nobody deploys an app that signs its own tokens by leaving it out. */
  AUTH_MODE: z.literal('dev-token'),
  JWT_SECRET: z.string().min(32),
  JWT_ISSUER: z.string().min(1).default('c3-api'),
  DEV_OWNER_ID: z.string().min(1).default('dev-owner'),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;
