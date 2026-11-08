# Kanban Starter Kit

A production-ready, real-time Kanban board for teams, built with Next.js, Postgres and Auth.js. It has workspaces with roles and email invites, and drag-and-drop boards that work with mouse, touch or keyboard. Every change appears instantly for everyone, across tabs and devices, with optimistic updates that roll back cleanly if the server rejects them. Card ordering uses fractional indexing under a per-board lock, so two people moving cards at the same moment never collide. Everything is typed end to end, validated at the server boundary and covered by unit, integration and end-to-end tests. Deploy to Vercel with Neon in minutes and make it your own.

## Screenshots

<!-- Add screenshots here: board (light + dark), card dialog, members page, mobile. -->

| Board | Card  | Members |
| ----- | ----- | ------- |
| _add_ | _add_ | _add_   |

## Features

- **Workspaces & roles:** owner, member and viewer, enforced on the server for every action
- **Email invites:** single-use, expiring links tied to the invited address. Owners can also copy the link.
- **Auth:** passwordless email magic links plus optional Google sign-in (Auth.js v5, database sessions)
- **Boards, columns, cards:** create, rename, reorder and delete
- **Drag and drop** with dnd-kit for cards and columns: mouse, touch and keyboard, with screen-reader announcements
- **Cards:** title, Markdown description with preview, assignees, labels, due date, checklist, comments
- **Activity log** on every card ("Ana moved this card from To do to Done · 2h ago")
- **Filters** by assignee, label and due date (overdue, today, next 7 days, none), kept in the URL so views can be shared
- **Live sync** across users and tabs via Server-Sent Events, with optimistic updates and automatic rollback
- **Conflict-free ordering** with fractional indexing, server-side intent resolution and automatic rebalancing
- **Polished UI:** responsive down to 375px, accessible, light and dark themes, loading, empty and error states everywhere
- **Rebrandable:** one file of CSS variables, one logo component
- **Tests:** Vitest unit and integration tests, Playwright end-to-end tests, and GitHub Actions CI with Postgres
- **Seed script** with a realistic demo workspace

## Stack

| Layer      | Choice                                            |
| ---------- | ------------------------------------------------- |
| Framework  | Next.js 16 (App Router, Server Actions), React 19 |
| Language   | TypeScript (strict)                               |
| Styling    | Tailwind CSS 4, Radix UI primitives, lucide icons |
| Database   | PostgreSQL + Drizzle ORM (postgres.js driver)     |
| Auth       | Auth.js v5: email magic link + Google             |
| DnD        | dnd-kit                                           |
| Validation | zod                                               |
| Testing    | Vitest, Playwright                                |
| Hosting    | Vercel + Neon Postgres                            |

## Quickstart

Requirements: Node 22+, Docker.

```bash
npm install
cp .env.example .env
npx auth secret                      # writes AUTH_SECRET to .env.local
                                     # (or paste `openssl rand -base64 33` into .env)
npm run db:up                        # Postgres on :5433 and Mailpit on :8026
npm run db:migrate
npm run db:seed                      # demo workspace "Acme Inc."
npm run dev
```

Open http://localhost:3000, sign in as `alice@example.com` (owner), and click the link in Mailpit at http://localhost:8026. Other demo users: `ben@example.com` and `priya@example.com` (members) and `dan@example.com` (viewer). To use your own address, run `SEED_OWNER_EMAIL=you@company.com npm run db:seed`.

### Scripts

| Script                    | What it does                                         |
| ------------------------- | ---------------------------------------------------- |
| `npm run dev`             | Start the dev server                                 |
| `npm run build` / `start` | Production build / serve                             |
| `npm run lint`            | ESLint (zero warnings allowed)                       |
| `npm run typecheck`       | Generate route types and run `tsc`                   |
| `npm test`                | Unit + integration tests (needs the local Postgres)  |
| `npm run test:unit`       | Unit tests only, no database                         |
| `npm run test:e2e`        | Build, then run Playwright against `kanban_e2e_test` |
| `npm run db:generate`     | Create a migration after changing the schema         |
| `npm run db:migrate`      | Apply migrations                                     |
| `npm run db:seed`         | (Re)create the demo workspace                        |
| `npm run db:studio`       | Browse the database with Drizzle Studio              |

First run of the e2e suite: `npx playwright install chromium`.

## Environment variables

| Variable             | Required | Description                                                                      |
| -------------------- | -------- | -------------------------------------------------------------------------------- |
| `DATABASE_URL`       | Yes      | Postgres connection string. On Vercel use Neon's **pooled** URL.                 |
| `AUTH_SECRET`        | Yes      | Secret for Auth.js. Generate with `npx auth secret`.                             |
| `EMAIL_SERVER`       | Prod     | SMTP URL for magic links and invites. Empty prints emails to the server console. |
| `EMAIL_FROM`         | Prod     | Sender, e.g. `Acme <no-reply@acme.com>`.                                         |
| `APP_URL`            | Prod     | Public base URL for invite links. Falls back to Vercel's production URL.         |
| `AUTH_GOOGLE_ID`     | No       | Google OAuth client id. Enables "Continue with Google".                          |
| `AUTH_GOOGLE_SECRET` | No       | Google OAuth client secret.                                                      |
| `CRON_SECRET`        | Prod     | Protects the daily event-pruning cron. Vercel sends it automatically.            |
| `TEST_DATABASE_URL`  | Tests    | Database for `npm test`. Name must end in `_test`.                               |
| `E2E_DATABASE_URL`   | Tests    | Database for `npm run test:e2e`. Name must end in `_test`.                       |
| `SEED_OWNER_EMAIL`   | No       | Also adds this address as an owner of the demo workspace when seeding.           |

## Deploying to Vercel

1. Push the repository to GitHub and import it in Vercel.
2. Add a Neon database from the Vercel Marketplace (Storage → Neon). This sets `DATABASE_URL`.
3. Add environment variables: `AUTH_SECRET`, `EMAIL_SERVER` and `EMAIL_FROM` (for example Resend, Postmark or SES SMTP credentials), `APP_URL` (your domain), `CRON_SECRET`, and optionally `AUTH_GOOGLE_ID`/`AUTH_GOOGLE_SECRET`.
4. For Google sign-in, add `https://<your-domain>/api/auth/callback/google` as an authorized redirect URI.
5. Deploy. `vercel.json` runs `npm run vercel-build`, which applies migrations before `next build`, and schedules the daily cron.

Live sync uses long-lived streaming responses on the default Node.js runtime. No extra infrastructure is needed.

## Project structure

```
src/
  app/                    Routes (App Router)
    (auth)/sign-in/       Magic link + Google sign-in
    (app)/onboarding/     Create a workspace
    (app)/w/[slug]/       Workspace: boards list, settings (members & invites)
    (app)/w/[slug]/b/[id] Board screen
    invite/[token]/       Accept an invite
    api/                  Auth.js, board snapshot + event stream, card detail, cron
  components/
    board/                Board UI: store, DnD canvas, columns, cards, filters, card dialog
    shell/                Header, workspace switcher, user menu, theme, logo
    ui/                   Buttons, inputs, dialogs, menus, avatars, states
  lib/                    Shared, framework-free logic (ordering, permissions, filters, validation)
  server/
    services/             Business logic (authorisation, transactions, events, activity)
    actions/              Server Actions: thin wrappers around services
    db/                   Drizzle schema, client, migrations runner, seed
    auth.ts, mail.ts, realtime.ts, access.ts
drizzle/                  SQL migrations
tests/
  integration/            Vitest against Postgres: concurrency, ordering, permissions, invites
  e2e/                    Playwright: auth, cards, drag and drop, realtime, permissions, invites
```

The rule of thumb: **`lib/` is pure, `server/services/` owns every rule, and `server/actions/` only wires requests to services.**

## Customizing

- **Brand and colours:** edit the CSS variables at the top of `src/app/globals.css` (`--primary`, surfaces, radii, shadows, label palette). Dark mode values sit right below. Change the logo and product name in `src/components/shell/logo.tsx`.
- **Roles and permissions:** `src/lib/permissions.ts` is the single policy table. The server enforces it and the UI reads it to hide controls.
- **Default columns and labels for new boards:** `DEFAULT_COLUMNS` and `DEFAULT_LABELS` in `src/server/services/boards.ts`.
- **Card fields:** add a column in `src/server/db/schema.ts` and run `npm run db:generate`. Then extend `CardSummary` in `src/lib/board/types.ts`, `loadCardSummaries` in `src/server/board-data.ts` and `updateCardSchema` in `src/lib/validation.ts`, and render it in `card-dialog.tsx` / `card-tile.tsx`.
- **Activity messages:** `src/lib/board/activity.ts`.
- **Emails:** `actionEmail` in `src/server/mail.ts` (layout) and the call sites in `auth.ts` and `services/invites.ts`.
- **Realtime transport:** swap `boardEventStream` (server) and `useBoardStream` (client) for a hosted pub/sub. Events are already written transactionally to `board_events`.
- **Auth providers:** add any Auth.js provider in `src/server/auth.ts`.

See [DECISIONS.md](DECISIONS.md) for the reasoning behind the architecture.

## License

Commercial license — see [LICENSE.md](LICENSE.md). Not for redistribution or resale as source code.
