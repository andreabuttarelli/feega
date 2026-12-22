import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  oxc: { tsconfig: false },
  resolve: { alias: { $lib: fileURLToPath(new URL('../src/lib', import.meta.url)) } },
  test: { fileParallelism: false, include: ['e2e/**/*.e2e.test.ts'], testTimeout: 30_000, hookTimeout: 90_000 }
});
