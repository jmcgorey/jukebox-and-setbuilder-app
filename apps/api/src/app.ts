import fastifyStatic from '@fastify/static';
import type { ApiError } from '@jukebox/shared';
import Fastify, { type FastifyServerOptions } from 'fastify';
import { extname } from 'node:path';
import type { Db } from './db/client.ts';
import { healthRoutes } from './routes/health.ts';

export interface AppOptions {
  db: Db;
  /** Folder containing the built web app. When set, the server also serves the web app. */
  webDistDir?: string;
  logger?: FastifyServerOptions['logger'];
}

function apiError(code: string, message: string): ApiError {
  return { error: { code, message } };
}

export async function buildApp({ db, webDistDir, logger = false }: AppOptions) {
  const app = Fastify({ logger });

  // Every error leaves the server in the one shared shape: { error: { code, message } }.
  app.setErrorHandler((err, request, reply) => {
    const status =
      typeof err === 'object' &&
      err !== null &&
      'statusCode' in err &&
      typeof err.statusCode === 'number'
        ? err.statusCode
        : 500;
    if (status >= 500) {
      request.log.error({ err }, 'Unhandled error');
      return reply.status(500).send(apiError('internal_error', 'Something went wrong.'));
    }
    const message = err instanceof Error ? err.message : 'The request was not valid.';
    return reply.status(status).send(apiError('bad_request', message));
  });

  await app.register(healthRoutes, { prefix: '/api', db });

  if (webDistDir) {
    await app.register(fastifyStatic, {
      root: webDistDir,
      // Vite puts a content hash in every file name under /assets, so those can be cached forever.
      // Everything else (index.html) is checked with the server on every visit.
      setHeaders(reply, filePath) {
        const isHashedAsset = /[\\/]assets[\\/]/.test(filePath);
        reply.header(
          'cache-control',
          isHashedAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
        );
      },
    });
  }

  app.setNotFoundHandler((request, reply) => {
    const path = request.url.split('?')[0] ?? '';
    const isApi = path === '/api' || path.startsWith('/api/');
    // Page addresses (no file extension) get the web app, which handles routing in the browser.
    if (webDistDir && !isApi && request.method === 'GET' && extname(path) === '') {
      return reply.header('cache-control', 'no-cache').sendFile('index.html');
    }
    return reply.status(404).send(apiError('not_found', 'Not found.'));
  });

  return app;
}
