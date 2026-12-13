import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    // The database tests share one test database and empty it before each test: one file at a time.
    fileParallelism: false,
  },
});
