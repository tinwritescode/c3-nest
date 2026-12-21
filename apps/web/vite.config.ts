import { messagesPlugin } from '@c3/web-i18n/vite';
import { reactPlugins } from '@c3/web-util/vite';
import tailwindcss from '@tailwindcss/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import { nitro } from 'nitro/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    tailwindcss(),
    messagesPlugin(),
    // Relative to src/. The route tree is generated, so it is never committed.
    tanstackStart({ router: { generatedRouteTree: 'generated/route-tree.gen.ts' } }),
    nitro({ plugins: ['./nitro/validate-env.ts'] }),
    // After Start, whose compiler must see the source first.
    reactPlugins(),
  ],
});
