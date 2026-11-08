import "dotenv/config";
import { runMigrations } from "../../src/server/db/migrator";
import { testDatabaseUrl } from "../test-database";

export default async function setup() {
  await runMigrations(testDatabaseUrl("TEST_DATABASE_URL", "postgres://postgres:postgres@localhost:5433/kanban_test"));
}
