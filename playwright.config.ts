import { defineConfig, devices } from '@playwright/test';

// Runs against the production build (`vite build`) served by `vite preview`, with the fake platform drivers.
export default defineConfig({
  testDir: 'tests/e2e',
  reporter: process.env.CI ? [['dot'], ['github']] : 'dot',
  forbidOnly: !!process.env.CI,
  retries: 0,
  use: { baseURL: 'http://127.0.0.1:4173', trace: 'off' },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
        // Sandboxes with a preinstalled browser set PW_CHROMIUM_PATH; CI uses the browser Playwright installs.
        launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
      },
    },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: 'npx vite preview --port 4173 --strictPort --host 127.0.0.1',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
