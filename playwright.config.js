import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/e2e', timeout: 120000, workers: 1,
  use: { baseURL: 'http://localhost:5273', launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {} },
  webServer: { command: 'node dev/server.mjs', url: 'http://localhost:5273', env: { PORT: '5273', API_PORT: '54398' }, timeout: 60000 },
});
