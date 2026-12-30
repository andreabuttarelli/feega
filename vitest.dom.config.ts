import { svelte } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { boardRender } from './packages/board-render/vite-plugin.mjs';

export default defineConfig({
  plugins: [svelte(), boardRender()],
  resolve: { conditions: ['browser'], alias: { $lib: fileURLToPath(new URL('./src/lib', import.meta.url)), '$env/dynamic/public': fileURLToPath(new URL('./src/test/env-public.ts', import.meta.url)) } },
  test: {
    name: 'dom',
    include: ['inspect/src/**/*.dom.test.ts', 'src/routes/**/*.dom.test.ts', 'desktop/src/**/*.dom.test.ts'],
    environment: 'jsdom',
    setupFiles: ['src/test/no-host-side-effects.ts', 'inspect/dom-setup.ts']
  }
});
