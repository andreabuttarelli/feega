import { defineConfig } from '@playwright/test';

const PORT = 4398;

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'webkit', use: { browserName: 'webkit' }, testMatch: /(bento-height|swipe-color)\.spec\.ts/ }
  ],
  use: { baseURL: `http://localhost:${PORT}`, acceptDownloads: true },
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 300_000
  }
});
