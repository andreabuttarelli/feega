import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: at('.'),
  plugins: [svelte()],
  resolve: {
    alias: [
      { find: '$lib/api/client', replacement: at('./api-client.ts') },
      { find: '$lib', replacement: at('../../../src/lib') }
    ]
  },
  server: { fs: { strict: false } }
});
