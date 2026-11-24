import type { ApiError, HealthResponse } from '@jukebox/shared';
import { sql } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { Db } from '../db/client.ts';
import { performers } from '../db/schema.ts';

/** `GET /api/health`: confirms the server is running and can read the database. */
export const healthRoutes: FastifyPluginAsync<{ db: Db }> = async (app, { db }) => {
  app.get('/health', async (request, reply): Promise<HealthResponse | ApiError> => {
    try {
      const [row] = await db.execute<{ server_time: string; performer_count: number }>(sql`
        select
          to_json(now()) #>> '{}' as server_time,
          (select count(*)::int from ${performers}) as performer_count
      `);
      if (!row) throw new Error('Health query returned no rows');
      return {
        status: 'ok',
        database: { serverTime: row.server_time, performerCount: row.performer_count },
      };
    } catch (err) {
      request.log.error({ err }, 'Health check could not read the database');
      return reply.status(503).send({
        error: {
          code: 'database_unavailable',
          message: 'The server could not reach the database.',
        },
      });
    }
  });
};
