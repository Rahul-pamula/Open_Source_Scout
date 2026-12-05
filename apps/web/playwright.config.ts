import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  use: { baseURL: 'http://127.0.0.1:4173', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run preview -- --base=/gitpick/dev/ --host 127.0.0.1 --port 4173',
    url: 'http://127.0.0.1:4173/gitpick/dev/',
    reuseExistingServer: !process.env.CI,
  },
});
