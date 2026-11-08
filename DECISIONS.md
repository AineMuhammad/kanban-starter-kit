# Decisions

Choices made where the brief left room, and why. Each one is easy to change. The relevant file is named.

## Platform

- **Next.js 16.4 with Cache Components turned off** (`next.config.ts`). Every screen is per-user, authenticated and live, so nothing benefits from a prerendered static shell. The classic dynamic model avoids wrapping every session read in `<Suspense>` and avoids prerender errors from date logic. You can turn it on later page by page.
- **Server Actions for writes, route handlers for reads and streaming.** Actions give typed, validated mutations. The board snapshot, card detail and the event stream are plain `GET` routes, so they can run in parallel and be cached by the browser where useful.
- **postgres.js driver** with `prepare: false`, so the same code works locally and against Neon's pooled (PgBouncer) connection string.
- **Node 22+** (`engines`). CI runs Node 24, the current Vercel default.

## Auth

- **Auth.js v5 (`next-auth@beta`) with database sessions** rather than JWTs. Sessions can be revoked instantly, which matters when someone is removed from a workspace. The e2e suite also uses this to sign test users in.
- **Magic links use the Nodemailer provider through our own mailer** (`src/server/mail.ts`). With `EMAIL_SERVER` empty, emails are printed to the server console, so local setup needs no SMTP. `docker-compose.yml` includes Mailpit for a real inbox.
- **Google is optional.** The button only appears when `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` are set. Google accounts link automatically to an existing account with the same email, because Google verifies email ownership.
- **Invites must be accepted by the invited address.** A leaked link can't be used by someone else, and changing the role on an invite means re-inviting.
- **Invite tokens and verification tokens are stored hashed.** The invite link is shown once to the owner (and emailed). Re-inviting the same email replaces the old link. Invites expire after 7 days.

## Roles

| Permission                                      | Owner | Member | Viewer |
| ----------------------------------------------- | :---: | :----: | :----: |
| View boards and cards                           |   ✓   |   ✓    |   ✓    |
| Create/rename boards                            |   ✓   |   ✓    |        |
| Edit columns, cards, labels, checklists         |   ✓   |   ✓    |        |
| Comment, and edit/delete own comments           |   ✓   |   ✓    |        |
| Delete boards, moderate others' comments        |   ✓   |        |        |
| Invite, change roles, remove members, workspace |   ✓   |        |        |

- Viewers cannot comment. This is the strictest reading of "viewer" (change in `src/lib/permissions.ts`).
- A workspace always keeps at least one owner. Anyone can leave a workspace.
- People outside a workspace get **404, not 403**, so board and card ids can't be probed.
- Removing a member also unassigns them from that workspace's cards.

## Ordering and concurrency

- **Fractional indexing** (`fractional-indexing` package, `src/lib/ordering.ts`). A move rewrites one key. Clients send the intended neighbours ("after card A, before card B"), never an index. The server resolves that intent against the committed state, so a drop still lands next to the right card after other people have moved things.
- **One row lock per board serialises writes** (`requireBoard(..., { lock: true })`). This guarantees:
  1. Two people dropping cards into the same gap get distinct keys.
  2. Event ids are assigned in commit order, so live clients never skip an event.

  Board-level write throughput is far beyond what a human team generates.

- **Keys are stored with `COLLATE "C"`**, so Postgres sorts exactly like JavaScript string comparison regardless of server locale.
- **Unique `(column_id, position)` and `(board_id, position)` constraints, deferred to commit time**, act as a safety net. They also let a whole column be rebalanced in one transaction.
- **Rebalancing:** when a key grows past 32 characters (the same gap used over and over), the whole column gets fresh evenly spaced keys in the same transaction.
- **Client ids for new cards and columns:** the client generates the UUID, so an optimistic card already has its final id and the server echo merges into it.

## Live sync

- **Server-Sent Events fed by an append-only `board_events` table** (`src/server/realtime.ts`), polled once a second per open connection. This works on any Postgres, including poolers that don't support `LISTEN/NOTIFY`, and on serverless hosts. Connections close after about 280 seconds (inside Vercel's 300-second limit), and the browser reconnects automatically with `Last-Event-ID`, so nothing is missed. To move to a push service (Ably, Pusher, Liveblocks), change `boardEventStream` and `useBoardStream`. Events are already written in the same transaction as the change.
- **Events carry full entity snapshots with a version number.** Applying an event is idempotent, and a stale event can never overwrite newer data.
- **Optimistic updates with rollback** (`src/components/board/store.tsx`). Each mutation records the entities it touches. On failure those entities are restored, a toast explains why, and the board resyncs from a fresh snapshot.
- **Snapshots are read in a repeatable-read transaction**, so the stream cursor matches the data exactly.
- **Old events are pruned daily** by `/api/cron/prune-events` (Vercel Cron, 3-day retention). Clients that reconnect after an outage always resync from a snapshot.
- **Access is re-checked every 15 seconds on open streams**, so removed members stop receiving updates.

## Product details

- **New boards** get the columns To do / In progress / Done and the labels Bug, Feature, Improvement, Design.
- **Filters** (assignee, label, due date) are combined with AND across facets and OR within one facet. They live in the URL, so a filtered view can be shared. The open card is also in the URL (`?card=`).
- **Dragging while filtered** places the card relative to its visible neighbours. Hidden cards keep their positions.
- **Due dates** are calendar dates (no time zone). "Overdue" and "Due soon" are computed in the viewer's local time.
- **Markdown** uses `react-markdown` with GFM (tables, task lists). Raw HTML is never rendered. Links open in a new tab with `rel="noopener noreferrer nofollow"`.
- **Deleting a column deletes its cards**, after a confirmation.
- **Keyboard:** Space picks up a card or column (the grip button in the column header), arrow keys move it, Space drops and Escape cancels. Enter opens a card. The card dialog also has a "Move to" select as a simple alternative.
- **Theme:** light, dark or system, from the account menu. All colours are CSS variables in `src/app/globals.css`.

## Testing

- **Vitest has two projects.** `unit` covers pure logic with no database. `integration` covers services against a real Postgres. Both refuse to run unless the database name ends in `_test`.
- **Playwright runs against a production build**, using its own `kanban_e2e_test` database. Tests sign users in by creating database sessions directly. The sign-in test exercises the real magic-link callback with a token minted the same way Auth.js mints them.

## Not included (good next steps)

- **Rate limiting** for sign-in emails and invites. Add it at the edge (Vercel Firewall rate-limit rules) or in `signInWithEmail` / `createInvite`.
- **Presence** (who is viewing a board), **attachments**, **card archive/search** and **board templates**.
- **Email deliverability setup** (SPF/DKIM) belongs to your email provider.
