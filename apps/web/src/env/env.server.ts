import { z } from 'zod';

import { type PublicEnv, publicEnvSchema, type ServerEnv, serverEnvSchema } from './schema';

type Environment = Record<string, string | undefined>;

/** The variables only the server may see. Read it inside a handler, not while a module loads. */
export function serverEnv(environment: Environment = process.env): ServerEnv {
  return parse(serverEnvSchema, environment);
}

export function publicEnvOnServer(environment: Environment = process.env): PublicEnv {
  return parse(publicEnvSchema, environment);
}

/** Throws one error that names every missing or invalid variable, without printing its value. */
export function validateEnv(environment: Environment = process.env): void {
  parse(z.object({ ...publicEnvSchema.shape, ...serverEnvSchema.shape }), environment);
}

function parse<Schema extends z.ZodType>(
  schema: Schema,
  environment: Environment,
): z.infer<Schema> {
  const result = schema.safeParse(environment);
  if (result.success) {
    return result.data;
  }
  throw new Error(
    `Invalid environment. See apps/web/.env.example.\n${z.prettifyError(result.error)}`,
  );
}
