import { z } from 'zod';

/** What the browser may see. The server sends it with every page, so never put a secret here. */
export const publicEnvSchema = z.object({
  /** The API's origin. Server and browser use the same one, because it is part of the query keys. */
  PUBLIC_API_URL: z.url({ protocol: /^https?$/ }).transform((url) => url.replace(/\/+$/, '')),
});

/** What only the server may see. */
export const serverEnvSchema = z.object({
  /** Required, so nobody deploys an app that signs its own tokens by leaving it out. */
  AUTH_MODE: z.literal('dev-token'),
  JWT_SECRET: z.string().min(32),
  JWT_ISSUER: z.string().min(1).default('c3-api'),
  DEV_OWNER_ID: z.string().min(1).default('dev-owner'),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;
