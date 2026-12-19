// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  site: 'https://vatsalp.com',
  // Fetch internal pages on hover/focus so clicks feel instant.
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  // The CSS is ~7 KB gzipped; inlining it saves a round trip before first paint.
  build: { inlineStylesheets: 'always' },
  vite: {
    plugins: [tailwindcss()]
  }
});
