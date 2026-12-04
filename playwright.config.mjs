import { defineConfig } from '@playwright/test';

const port = process.env.DINEEASY_TEST_PORT || '3100';
const baseURL = 'http://127.0.0.1:' + port;

export default defineConfig({
    testDir: 'tests/e2e',
    fullyParallel: false,
    retries: 0,
    reporter: [['list'], ['html', { open: 'never' }]],
    use: {
        baseURL,
        trace: 'retain-on-failure',
        launchOptions: { executablePath: process.env.DINEEASY_CHROMIUM_PATH }
    },
    projects: [
        { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
        { name: 'tablet', use: { viewport: { width: 768, height: 1024 }, hasTouch: true } },
        { name: 'mobile', use: { viewport: { width: 390, height: 844 }, hasTouch: true } }
    ],
    webServer: {
        command: 'node --experimental-test-module-mocks --import ./tests/e2e/mock-mail.mjs server.mjs',
        env: { PORT: port, DINEEASY_DB_PATH: ':memory:', DATABASE_URL: '', GMAIL_USER: 'sender@example.org', GMAIL_CLIENT_ID: '', GMAIL_APP_PASSWORD: 'test-only' },
        url: baseURL + '/api/status',
        reuseExistingServer: false
    }
});
