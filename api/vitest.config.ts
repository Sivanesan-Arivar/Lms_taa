import { defineConfig } from 'vitest/config';

// `npm test`: fast tests that need no database.
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    exclude: ['tests/integration/**', 'node_modules/**', 'dist/**'],
  },
});
