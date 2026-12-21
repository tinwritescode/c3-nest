import { createReadStream } from 'node:fs';
import { createRequire } from 'node:module';

import babel from '@rolldown/plugin-babel';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';
import type { Plugin, PluginOption } from 'vite';
import { defineConfig, type ViteUserConfig } from 'vitest/config';

// Node loads this file itself, by stripping its types: keep it to one file with erasable syntax.

/** React with React Compiler. In an app, list it after `tanstackStart()`. */
export function reactPlugins(): PluginOption[] {
  // Babel, because the compiler's Rust port is still experimental.
  return [react(), babel({ presets: [reactCompilerPreset()] })];
}

const WORKER_URL = '/mockServiceWorker.js';

/** Serves the service worker of the installed MSW version, so no copy of it is committed. */
function mswWorker(): Plugin {
  const workerFile = createRequire(import.meta.url).resolve('msw/mockServiceWorker.js');
  return {
    name: 'c3:msw-worker',
    configureServer(server) {
      server.middlewares.use(WORKER_URL, (_request, response, next) => {
        response.setHeader('Content-Type', 'text/javascript');
        createReadStream(workerFile).on('error', next).pipe(response);
      });
    },
  };
}

interface WebTestOptions {
  /** Plugins the project needs besides React, such as Tailwind. */
  readonly plugins?: PluginOption[];
  /** Dependencies of the project that Vite would otherwise discover during the run and reload for. */
  readonly optimizeDeps?: string[];
}

/** How long a click or `expect.element` waits: enough for a slow CI core. */
const ACTION_TIMEOUT_MS = 5000;

/** Tests without JSX that still need the browser or MSW's service worker. */
const BROWSER_ONLY = 'src/**/*.browser.spec.ts';

/**
 * The Vitest config of a web project. `*.spec.ts` runs in Node; `*.spec.tsx` and
 * `*.browser.spec.ts` run in headless Chromium, with MSW answering for the API.
 */
export function defineWebTestConfig(options: WebTestOptions = {}): ViteUserConfig {
  return defineConfig({
    plugins: [reactPlugins(), mswWorker(), options.plugins],
    optimizeDeps: {
      include: [
        'react',
        'react-dom/client',
        'react/compiler-runtime',
        'react/jsx-dev-runtime',
        'vitest-browser-react',
        ...(options.optimizeDeps ?? []),
      ],
    },
    test: {
      passWithNoTests: true,
      // Several worktrees test at once: let the system choose the browser server's port.
      api: { port: 0 },
      // One Chromium page each. Nx runs two projects at once, which must fit in 4 GB.
      maxWorkers: 2,
      projects: [
        {
          extends: true,
          test: {
            name: 'node',
            include: ['src/**/*.spec.ts'],
            exclude: [BROWSER_ONLY],
            environment: 'node',
          },
        },
        {
          extends: true,
          test: {
            name: 'browser',
            include: ['src/**/*.spec.tsx', BROWSER_ONLY],
            testTimeout: 15_000,
            // Read only when the provider has an actionTimeout; else a missing element takes until
            // the test times out.
            expect: { poll: { timeout: ACTION_TIMEOUT_MS } },
            browser: {
              enabled: true,
              headless: true,
              provider: playwright({ actionTimeout: ACTION_TIMEOUT_MS }),
              instances: [{ browser: 'chromium' }],
              screenshotFailures: false,
            },
          },
        },
      ],
    },
  });
}
