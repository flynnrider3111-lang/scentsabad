import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

/**
 * Lazy database initialisation.
 *
 * The connection is created on first use at request time — never at module
 * import time. This keeps `next build` (and Vercel's page-data collection)
 * working even when DATABASE_URL is only injected at runtime, and avoids
 * opening sockets during the build phase.
 */

type Database = NodePgDatabase<typeof schema>;

const globalForDb = globalThis as typeof globalThis & {
  __scentsabadPool?: Pool;
  __scentsabadDb?: Database;
};

function resolvePool(): Pool {
  if (globalForDb.__scentsabadPool) return globalForDb.__scentsabadPool;

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL is required. Add it to your hosting environment variables (Vercel → Settings → Environment Variables)."
    );
  }

  const needsSsl = /neon\.tech|neon\.build|render\.com|sslmode=require/i.test(databaseUrl);
  const instance = new Pool({
    connectionString: databaseUrl,
    // Managed providers (Neon, Render) terminate TLS at the edge and require it.
    ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    // Small pools are intentional for serverless/Cloud Run concurrency limits.
    max: 4,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 10000,
  });

  globalForDb.__scentsabadPool = instance;
  return instance;
}

function resolveDb(): Database {
  if (globalForDb.__scentsabadDb) return globalForDb.__scentsabadDb;
  const instance = drizzle(resolvePool(), { schema });
  globalForDb.__scentsabadDb = instance;
  return instance;
}

function forward<T extends object>(resolve: () => T): T {
  return new Proxy({} as T, {
    get(_target, property) {
      const real = resolve();
      const value = Reflect.get(real, property, real);
      return typeof value === "function" ? value.bind(real) : value;
    },
  });
}

export const pool: Pool = forward(resolvePool);
export const db: Database = forward(resolveDb);
