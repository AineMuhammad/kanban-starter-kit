import "dotenv/config";
import { runMigrations } from "./migrator";

/** CLI: `npm run db:migrate` (uses DATABASE_URL) or `tsx src/server/db/migrate.ts <url>`. */
const url = process.argv[2] ?? process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}
runMigrations(url)
  .then(() => console.log("✓ Migrations applied"))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
