import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./schema";

export type Database = NeonHttpDatabase<typeof schema>;

let cachedDb: Database | null = null;

/**
 * Lazy Neon HTTP Drizzle client initializer.
 * Deliberately defers reading DATABASE_URL until first query so `next build`
 * succeeds in CI environments where runtime DB secrets are not present.
 */
export function getDb(): Database {
  if (cachedDb) {
    return cachedDb;
  }

  const connectionString =
    process.env.DATABASE_URL || process.env.POSTGRES_URL || "";

  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not configured. Pull environment variables with `vercel env pull .env.local`."
    );
  }

  const sql = neon(connectionString);
  cachedDb = drizzle(sql, { schema });
  return cachedDb;
}
