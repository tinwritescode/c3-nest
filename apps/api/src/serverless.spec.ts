import { describe, expect, test } from 'bun:test';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';

import { Pool } from 'pg';
import { z } from 'zod';

// Vercel runs the function from the repository root (where vercel.json and `api/` live),
// so this spawns the root `api/index.ts` entrypoint with the repo root as its working directory.
const REPO_ROOT = resolve(import.meta.dir, '..', '..', '..');

const SERVE_ENTRYPOINT = `
import { createServer } from 'node:http';
import handler from './api/index.ts';
const server = createServer((req, res) => { void handler(req, res); });
server.listen(0, '127.0.0.1', () => {
  const address = server.address();
  if (address && typeof address === 'object') console.log('LISTENING ' + address.port);
});
`;

const tokenSchema = z.object({ access_token: z.string() });
const notesPageSchema = z.object({ items: z.array(z.unknown()) });

async function waitForPort(proc: ReturnType<typeof Bun.spawn>): Promise<number> {
  const stdout = proc.stdout;
  if (!(stdout instanceof ReadableStream)) {
    throw new Error('expected piped stdout');
  }
  const decoder = new TextDecoder();
  let seen = '';
  for await (const chunk of stdout) {
    seen += decoder.decode(chunk);
    const match = /LISTENING (\d+)/.exec(seen);
    if (match?.[1]) {
      return Number(match[1]);
    }
  }
  throw new Error(`serverless entrypoint exited before listening: ${seen}`);
}

describe('Vercel serverless entrypoint (api/index.ts)', () => {
  test('serves the API from the repo root and applies migrations on a fresh database', async () => {
    const testDbUrl = process.env['TEST_DATABASE_URL']?.trim();
    if (!testDbUrl) {
      return;
    }

    const dbName = `c3_serverless_${randomUUID().replaceAll('-', '')}`;
    const admin = new Pool({ connectionString: testDbUrl, max: 1 });
    await admin.query(`CREATE DATABASE ${dbName}`);
    const freshUrl = new URL(testDbUrl);
    freshUrl.pathname = `/${dbName}`;

    const proc = Bun.spawn(['bun', '--eval', SERVE_ENTRYPOINT], {
      cwd: REPO_ROOT,
      env: {
        ...process.env,
        APP_ENV: 'development',
        DATABASE_URL: freshUrl.toString(),
        DB_AUTO_MIGRATE: 'true',
        AUTH_PROVIDER: 'local',
        AUTH_DEMO_ENABLED: 'true',
        GO_ENGINE_URL: '',
      },
      stdout: 'pipe',
      stderr: 'inherit',
    });

    try {
      const port = await waitForPort(proc);
      const base = `http://127.0.0.1:${port}`;

      const health = await fetch(`${base}/healthz`);
      expect(health.status).toBe(200);

      const tokenRes = await fetch(`${base}/api/v1/auth/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'demo', password: 'demo1234' }),
      });
      expect(tokenRes.status).toBe(200);
      const { access_token: token } = tokenSchema.parse(await tokenRes.json());

      const notesRes = await fetch(`${base}/api/v1/notes`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(notesRes.status).toBe(200);
      expect(notesPageSchema.parse(await notesRes.json()).items).toEqual([]);
    } finally {
      proc.kill();
      await proc.exited;
      await admin.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
      await admin.end();
    }
  }, 60_000);
});
