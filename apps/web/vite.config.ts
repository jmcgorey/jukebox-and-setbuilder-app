import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

// The API port comes from the root .env (PORT), so the dev proxy follows it.
try {
  process.loadEnvFile(new URL('../../.env', import.meta.url));
} catch {
  // No .env file: use the default port.
}
const apiPort = process.env.PORT || '3000';

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,
    strictPort: true,
    // In development, Vite forwards /api calls to Fastify, so the app uses one address like production.
    proxy: {
      '/api': `http://127.0.0.1:${apiPort}`,
    },
  },
  test: {
    environment: 'node',
  },
});
