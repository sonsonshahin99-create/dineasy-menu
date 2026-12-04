import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        include: ['tests/unit/**/*.test.mjs'],
        environment: 'jsdom',
        coverage: {
            provider: 'v8',
            include: ['**/*.{js,mjs,cjs}'],
            exclude: ['vitest.config.mjs', 'playwright.config.mjs', 'scripts/**', 'assets/vendor/**', 'tests/**', 'node_modules/**', 'coverage/**', 'playwright-report/**', 'test-results/**'],
            reporter: ['text-summary', 'html', 'json'],
            skipFull: false,
            thresholds: { statements: 100, branches: 100, functions: 100, lines: 100, perFile: true }
        }
    }
});
