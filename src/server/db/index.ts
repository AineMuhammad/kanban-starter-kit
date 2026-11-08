import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
/** Anything that can run queries: the root client or an open transaction. */
export type Executor = Database | Transaction;

function createClient() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env first.");
  // `prepare: false` keeps us compatible with transaction-mode poolers such as Neon's.
  return postgres(url, {
    max: Number(process.env.DATABASE_POOL_SIZE ?? 10),
    prepare: false,
  });
}

// Reuse one pool across hot reloads in development.
const globalForDb = globalThis as unknown as {
  __kanbanSql?: ReturnType<typeof postgres>;
};
export const sql = globalForDb.__kanbanSql ?? createClient();
if (process.env.NODE_ENV !== "production") globalForDb.__kanbanSql = sql;

export const db: Database = drizzle(sql, { schema });
