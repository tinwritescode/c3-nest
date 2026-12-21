import { reactPlugins } from '@c3/web-util/vite';
import tailwindcss from '@tailwindcss/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import { nitro } from 'nitro/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    tailwindcss(),
    // Relative to src/. The route tree is generated, so it is never committed.
    tanstackStart({ router: { generatedRouteTree: 'generated/route-tree.gen.ts' } }),
    nitro({
      plugins: ['./nitro/validate-env.ts'],
      // Next to the API and its database; see the root vercel.json.
      vercel: { functions: { regions: ['sin1'] } },
    }),
    // After Start, whose compiler must see the source first.
    reactPlugins(),
  ],
});
