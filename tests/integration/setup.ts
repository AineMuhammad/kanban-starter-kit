import "dotenv/config";
import { afterAll, beforeEach } from "vitest";
import { testDatabaseUrl, TABLES } from "../test-database";

// Must run before anything imports the db module.
process.env.DATABASE_URL = testDatabaseUrl(
  "TEST_DATABASE_URL",
  "postgres://postgres:postgres@localhost:5433/kanban_test",
);
process.env.EMAIL_SERVER = "";

const { sql } = await import("../../src/server/db");

beforeEach(async () => {
  await sql.unsafe(`TRUNCATE ${TABLES.map((t) => `"${t}"`).join(", ")} RESTART IDENTITY CASCADE`);
});

afterAll(async () => {
  await sql.end({ timeout: 5 });
});
