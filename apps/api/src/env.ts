import { z } from 'zod';

// Values from the root .env file (in development) or the host's settings (in production).
const envSchema = z.object({
  DATABASE_URL: z
    .string()
    .min(
      1,
      'DATABASE_URL is not set. Copy .env.example to .env and add your database connection string.',
    ),
  PORT: z.coerce.number().int().positive().default(3000),
  // 127.0.0.1 keeps the server private to this computer. Hosts like Render need 0.0.0.0.
  HOST: z.string().min(1).default('127.0.0.1'),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map((issue) => `  - ${issue.message}`).join('\n');
    throw new Error(`Invalid environment settings:\n${problems}`);
  }
  return result.data;
}
