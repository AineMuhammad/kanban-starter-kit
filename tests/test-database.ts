/**
 * Resolves the database a test suite may use and refuses anything that does not
 * look like a disposable test database, so tests can never touch real data.
 */
export function testDatabaseUrl(envVar: "TEST_DATABASE_URL" | "E2E_DATABASE_URL", fallback: string): string {
  const url = process.env[envVar] || fallback;
  const name = new URL(url).pathname.replace(/^\//, "");
  if (!name.endsWith("_test")) {
    throw new Error(`${envVar} must point at a database whose name ends in "_test" (got "${name}").`);
  }
  return url;
}

export const TABLES = [
  "board_events",
  "card_activities",
  "comments",
  "checklist_items",
  "card_labels",
  "labels",
  "card_assignees",
  "cards",
  "columns",
  "boards",
  "invites",
  "memberships",
  "workspaces",
  "sessions",
  "accounts",
  "verification_tokens",
  "users",
];
