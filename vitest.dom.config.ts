import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [svelte()],
  resolve: { conditions: ['browser'] },
  test: {
    name: 'dom',
    include: ['inspect/src/**/*.dom.test.ts'],
    environment: 'jsdom',
    setupFiles: ['src/test/no-host-side-effects.ts', 'inspect/dom-setup.ts']
  }
});
