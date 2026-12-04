import { defineConfig } from '@playwright/test';

export default defineConfig({
    testDir: 'tests/e2e',
    fullyParallel: false,
    retries: 0,
    reporter: [['list'], ['html', { open: 'never' }]],
    use: { baseURL: 'http://127.0.0.1:3100', trace: 'retain-on-failure' },
    projects: [
        { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
        { name: 'tablet', use: { viewport: { width: 768, height: 1024 }, hasTouch: true } },
        { name: 'mobile', use: { viewport: { width: 390, height: 844 }, hasTouch: true } }
    ],
    webServer: {
        command: 'node --experimental-test-module-mocks --import ./tests/e2e/mock-mail.mjs server.mjs',
        env: { PORT: '3100', DINEEASY_DB_PATH: ':memory:', GMAIL_USER: 'sender@example.org', GMAIL_APP_PASSWORD: 'test-only' },
        url: 'http://127.0.0.1:3100/api/status',
        reuseExistingServer: false
    }
});
