import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildApp } from './app.ts';
import { createDb } from './db/client.ts';
import { loadEnv } from './env.ts';

// `--serve-web` is passed by `pnpm start`: the server also serves the built web app.
// In `pnpm dev`, Vite serves the web app instead and forwards /api calls here.
const serveWeb = process.argv.includes('--serve-web');
const webDistDir = fileURLToPath(new URL('../../web/dist/', import.meta.url));

const env = loadEnv();

if (serveWeb && !existsSync(`${webDistDir}index.html`)) {
  console.error('The web app has not been built yet. Run `pnpm build` first.');
  process.exit(1);
}

const { db, close } = createDb(env.DATABASE_URL);
const app = await buildApp({
  db,
  webDistDir: serveWeb ? webDistDir : undefined,
  logger: { level: 'info' },
});

async function shutdown(signal: string) {
  app.log.info(`Received ${signal}, shutting down`);
  await app.close();
  await close();
  process.exit(0);
}
process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));

await app.listen({ port: env.PORT, host: env.HOST });
if (serveWeb) app.log.info(`Jukebox is running at http://${env.HOST}:${env.PORT}`);
