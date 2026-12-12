import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  retries: 1,
  use: { baseURL: 'http://127.0.0.1:3000', ...devices['Desktop Chrome'] },
  webServer: {
    command: 'npm run start -- --hostname 127.0.0.1',
    // Never let isolated tests contact the real authentication or cellar API.
    env: { NEON_AUTH_BASE_URL: '', NEXT_PUBLIC_NEON_DATA_API_URL: '' },
    url: 'http://127.0.0.1:3000',
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
