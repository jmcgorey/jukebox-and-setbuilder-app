import { defineConfig } from 'vitest/config';

try {
  process.loadEnvFile(new URL('../../.env', import.meta.url));
} catch {
  // No .env file (e.g. in CI): use the environment as it is.
}

export default defineConfig({
  test: {
    // Database tests share one test database and empty its tables, so test files run one at a time.
    fileParallelism: false,
  },
});
