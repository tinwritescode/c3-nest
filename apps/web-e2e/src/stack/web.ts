import { resolve } from 'node:path';

import { type Server, startServer } from './process';

const WEB_DIR = resolve(import.meta.dirname, '../../../web');

interface WebOptions {
  readonly apiUrl: string;
  readonly jwtSecret: string;
  readonly env?: Record<string, string>;
  readonly name?: string;
}

/** The built web app; `web-e2e:e2e` builds it first. `address` is its origin. */
export function startWeb(options: WebOptions): Promise<Server> {
  const { apiUrl, jwtSecret, env = {}, name = 'web' } = options;
  return startServer({
    name,
    command: ['node', '.output/server/index.mjs'],
    cwd: WEB_DIR,
    env: {
      NODE_ENV: 'production',
      APP_ENV: 'test',
      HOST: '127.0.0.1',
      PORT: '0',
      PUBLIC_API_URL: apiUrl,
      AUTH_MODE: 'dev-token',
      JWT_SECRET: jwtSecret,
      ...env,
    },
    listening: /Listening on:\s+(http:\/\/[^\s/]+)/,
  });
}
