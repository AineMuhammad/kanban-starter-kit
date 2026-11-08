import postgres from "postgres";
import { runMigrations } from "../../src/server/db/migrator";
import { TABLES } from "../test-database";

export default async function globalSetup() {
  const url = process.env.DATABASE_URL!;
  await runMigrations(url);
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  await sql.unsafe(`TRUNCATE ${TABLES.map((t) => `"${t}"`).join(", ")} RESTART IDENTITY CASCADE`);
  await sql.end();
}
