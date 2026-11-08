import "dotenv/config";
import { eq, inArray } from "drizzle-orm";
import { generateNKeysBetween } from "fractional-indexing";
import type { ActivityPayloads, ActivityType } from "../../lib/board/activity";
import { toISODate } from "../../lib/board/filters";
import type { LabelColor } from "../../lib/board/labels";
import type { Role } from "../../lib/permissions";

/**
 * Creates a realistic demo workspace. Idempotent: it only ever deletes the demo
 * workspace and demo users it created, never anything else.
 *
 *   npm run db:seed
 *   SEED_OWNER_EMAIL=you@company.com npm run db:seed   # also make yourself an owner
 */

const DEMO_SLUG = "acme";
const people = [
  {
    key: "alice",
    name: "Alice Chen",
    email: "alice@example.com",
    role: "owner",
  },
  {
    key: "ben",
    name: "Ben Martinez",
    email: "ben@example.com",
    role: "member",
  },
  {
    key: "priya",
    name: "Priya Patel",
    email: "priya@example.com",
    role: "member",
  },
  { key: "dan", name: "Dan Okafor", email: "dan@example.com", role: "viewer" },
] as const satisfies readonly {
  key: string;
  name: string;
  email: string;
  role: Role;
}[];
type Person = (typeof people)[number]["key"];

type SeedCard = {
  title: string;
  description?: string;
  labels?: string[];
  assignees?: Person[];
  /** Days from today; negative is overdue. */
  due?: number;
  checklist?: [string, boolean][];
  comments?: [Person, string, number][];
};

type SeedBoard = {
  name: string;
  labels: [string, LabelColor][];
  columns: [string, SeedCard[]][];
};

const boards: SeedBoard[] = [
  {
    name: "Product Launch",
    labels: [
      ["Bug", "red"],
      ["Feature", "blue"],
      ["Design", "purple"],
      ["Research", "amber"],
      ["Infra", "teal"],
      ["Urgent", "orange"],
    ],
    columns: [
      [
        "Backlog",
        [
          {
            title: "Explore usage-based pricing tiers",
            labels: ["Research"],
            assignees: ["priya"],
            description:
              "Compare per-seat vs usage pricing for teams of 5–50.\n\n- Interview 3 existing customers\n- Benchmark Linear, Notion, Asana",
          },
          { title: "Dark mode for email templates", labels: ["Design"] },
          {
            title: "SAML single sign-on",
            labels: ["Feature"],
            description: "Enterprise prospects keep asking. Start with Okta and Azure AD.",
          },
        ],
      ],
      [
        "To do",
        [
          {
            title: "Write launch announcement blog post",
            labels: ["Feature"],
            assignees: ["alice"],
            due: 5,
            checklist: [
              ["Outline", true],
              ["First draft", false],
              ["Review with marketing", false],
            ],
          },
          {
            title: "Set up status page",
            labels: ["Infra"],
            assignees: ["ben"],
            due: 3,
          },
          {
            title: "Onboarding checklist for new workspaces",
            labels: ["Feature", "Design"],
            assignees: ["priya", "alice"],
            due: 9,
          },
        ],
      ],
      [
        "In progress",
        [
          {
            title: "Realtime presence indicators",
            labels: ["Feature"],
            assignees: ["ben"],
            due: 2,
            description:
              "Show who else is viewing a board.\n\n### Acceptance criteria\n- [x] Avatars in the board header\n- [ ] Fade out after 30s idle\n- [ ] Works across tabs\n\nSee the `presence` channel in the realtime service.",
            checklist: [
              ["Server channel", true],
              ["Header avatars", true],
              ["Idle timeout", false],
            ],
            comments: [
              ["alice", "Looks great on staging! Can we also show a count when there are more than 5 people?", 26],
              ["ben", "Good call, adding a `+N` overflow chip.", 20],
            ],
          },
          {
            title: "Checkout fails for coupons over 100%",
            labels: ["Bug", "Urgent"],
            assignees: ["priya"],
            due: -1,
            description:
              "Repro: apply `LAUNCH150` at checkout → 500 error. We should clamp discounts at 100% and validate on creation.",
            comments: [["priya", "Root cause found: the discount is applied before the min-price check.", 3]],
          },
        ],
      ],
      [
        "Review",
        [
          {
            title: "Redesign pricing page",
            labels: ["Design"],
            assignees: ["alice", "priya"],
            due: 0,
            checklist: [
              ["Wireframes", true],
              ["Hi-fi mockups", true],
              ["Copy review", false],
              ["Accessibility pass", false],
            ],
            comments: [["dan", "The annual toggle is easy to miss on mobile.", 5]],
          },
        ],
      ],
      [
        "Done",
        [
          {
            title: "Migrate to Postgres 17",
            labels: ["Infra"],
            assignees: ["ben"],
            checklist: [
              ["Staging", true],
              ["Production", true],
            ],
          },
          {
            title: "Fix flaky login test",
            labels: ["Bug"],
            assignees: ["ben"],
          },
          {
            title: "Customer interviews: round one",
            labels: ["Research"],
            assignees: ["priya"],
          },
        ],
      ],
    ],
  },
  {
    name: "Marketing Website",
    labels: [
      ["Content", "green"],
      ["SEO", "indigo"],
      ["Design", "purple"],
    ],
    columns: [
      [
        "Ideas",
        [
          { title: "Customer story: Northwind", labels: ["Content"] },
          { title: "Comparison pages", labels: ["SEO"] },
        ],
      ],
      [
        "Writing",
        [
          {
            title: "Homepage hero copy refresh",
            labels: ["Content"],
            assignees: ["alice"],
            due: 4,
          },
        ],
      ],
      [
        "Published",
        [
          {
            title: "Launch week landing page",
            labels: ["Design", "Content"],
            assignees: ["priya"],
          },
        ],
      ],
    ],
  },
];

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000);
function isoInDays(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

async function main() {
  if (process.env.NODE_ENV === "production" && !process.argv.includes("--force")) {
    throw new Error("Refusing to seed with NODE_ENV=production. Pass --force if you really mean it.");
  }
  const { db, sql } = await import("./index");
  const s = await import("./schema");

  await db.transaction(async (tx) => {
    await tx.delete(s.workspaces).where(eq(s.workspaces.slug, DEMO_SLUG));
    await tx.delete(s.users).where(
      inArray(
        s.users.email,
        people.map((p) => p.email),
      ),
    );

    const users = await tx
      .insert(s.users)
      .values(
        people.map((p) => ({
          name: p.name,
          email: p.email,
          emailVerified: new Date(),
        })),
      )
      .returning();
    const userId = Object.fromEntries(people.map((p, i) => [p.key, users[i].id])) as Record<Person, string>;
    const nameOf = (key: Person) => people.find((p) => p.key === key)!.name;

    const [workspace] = await tx.insert(s.workspaces).values({ name: "Acme Inc.", slug: DEMO_SLUG }).returning();
    await tx.insert(s.memberships).values(
      people.map((p) => ({
        workspaceId: workspace.id,
        userId: userId[p.key],
        role: p.role,
      })),
    );

    const ownerEmail = process.env.SEED_OWNER_EMAIL?.trim().toLowerCase();
    if (ownerEmail) {
      const [existing] = await tx.select().from(s.users).where(eq(s.users.email, ownerEmail));
      const owner = existing ?? (await tx.insert(s.users).values({ email: ownerEmail }).returning())[0];
      await tx.insert(s.memberships).values({ workspaceId: workspace.id, userId: owner.id, role: "owner" });
    }

    for (const seedBoard of boards) {
      const [board] = await tx
        .insert(s.boards)
        .values({
          workspaceId: workspace.id,
          name: seedBoard.name,
          createdById: userId.alice,
          createdAt: hoursAgo(24 * 14),
        })
        .returning();
      const labels = await tx
        .insert(s.labels)
        .values(
          seedBoard.labels.map(([name, color]) => ({
            boardId: board.id,
            name,
            color,
          })),
        )
        .returning();
      const labelId = (name: string) => labels.find((l) => l.name === name)!.id;

      const columnKeys = generateNKeysBetween(null, null, seedBoard.columns.length);
      for (const [columnIndex, [columnName, seedCards]] of seedBoard.columns.entries()) {
        const [column] = await tx
          .insert(s.columns)
          .values({
            boardId: board.id,
            name: columnName,
            position: columnKeys[columnIndex],
          })
          .returning();
        const cardKeys = generateNKeysBetween(null, null, seedCards.length);

        for (const [cardIndex, seed] of seedCards.entries()) {
          const createdAt = hoursAgo(24 * (10 - cardIndex) + columnIndex * 5);
          const author = seed.assignees?.[0] ?? "alice";
          const [card] = await tx
            .insert(s.cards)
            .values({
              boardId: board.id,
              columnId: column.id,
              title: seed.title,
              description: seed.description ?? "",
              position: cardKeys[cardIndex],
              dueDate: seed.due === undefined ? null : isoInDays(seed.due),
              createdById: userId.alice,
              createdAt,
            })
            .returning();

          const activity = <T extends ActivityType>(type: T, data: ActivityPayloads[T], actor: Person, at: Date) =>
            tx.insert(s.cardActivities).values({
              cardId: card.id,
              actorId: userId[actor],
              type,
              data,
              createdAt: at,
            });

          await activity("card.created", { column: seedBoard.columns[0][0] }, "alice", createdAt);
          if (columnIndex > 0) {
            await activity(
              "card.moved",
              { from: seedBoard.columns[columnIndex - 1][0], to: columnName },
              author,
              hoursAgo(30 - cardIndex),
            );
          }
          if (seed.assignees?.length) {
            await tx.insert(s.cardAssignees).values(
              seed.assignees.map((key) => ({
                cardId: card.id,
                userId: userId[key],
              })),
            );
            await activity(
              "card.assignees_changed",
              { added: seed.assignees.map(nameOf), removed: [] },
              "alice",
              hoursAgo(48),
            );
          }
          if (seed.labels?.length) {
            await tx.insert(s.cardLabels).values(
              seed.labels.map((name) => ({
                cardId: card.id,
                labelId: labelId(name),
              })),
            );
          }
          if (seed.checklist?.length) {
            const keys = generateNKeysBetween(null, null, seed.checklist.length);
            await tx.insert(s.checklistItems).values(
              seed.checklist.map(([text, done], i) => ({
                cardId: card.id,
                text,
                done,
                position: keys[i],
              })),
            );
          }
          for (const [person, body, hours] of seed.comments ?? []) {
            await tx.insert(s.comments).values({
              cardId: card.id,
              authorId: userId[person],
              body,
              createdAt: hoursAgo(hours),
              updatedAt: hoursAgo(hours),
            });
            await activity("comment.added", { excerpt: body.slice(0, 120) }, person, hoursAgo(hours));
          }
        }
      }
    }
  });

  console.log(`✓ Seeded demo workspace "Acme Inc." at /w/${DEMO_SLUG}`);
  console.log(`  Sign in as ${people.map((p) => `${p.email} (${p.role})`).join(", ")}`);
  if (process.env.SEED_OWNER_EMAIL) console.log(`  ${process.env.SEED_OWNER_EMAIL} was added as an owner.`);
  await sql.end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
