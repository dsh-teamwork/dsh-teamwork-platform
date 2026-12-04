import { defineConfig } from 'vitest/config';

// The editor's tests need a DOM; they say so per file (`@vitest-environment jsdom`).
export default defineConfig({
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    exclude: ['**/node_modules/**', '**/dist/**'],
    environment: 'node',
  },
});
