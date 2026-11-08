import { and, asc, eq, gt } from "drizzle-orm";
import type { BoardEvent, StreamedEvent } from "@/lib/board/types";
import { getRole } from "./access";
import { db } from "./db";
import { boardEvents, boards } from "./db/schema";

export async function readEventsSince(boardId: string, cursor: number, limit = 200): Promise<StreamedEvent[]> {
  const rows = await db
    .select()
    .from(boardEvents)
    .where(and(eq(boardEvents.boardId, boardId), gt(boardEvents.id, cursor)))
    .orderBy(asc(boardEvents.id))
    .limit(limit);
  return rows.map((row) => ({
    ...(row.payload as BoardEvent),
    id: row.id,
    actorId: row.actorId,
  }));
}

/** False once the board is gone or the user has lost access to it. */
export async function canStillView(boardId: string, userId: string): Promise<boolean> {
  const [board] = await db.select({ workspaceId: boards.workspaceId }).from(boards).where(eq(boards.id, boardId));
  if (!board) return false;
  return (await getRole(db, board.workspaceId, userId)) !== null;
}

type StreamOptions = {
  boardId: string;
  userId: string;
  cursor: number;
  signal: AbortSignal;
  pollMs?: number;
  /** Close before the platform's function timeout; EventSource reconnects with Last-Event-ID. */
  maxLifetimeMs?: number;
};

/**
 * Server-Sent Events stream of board events, fed by polling the indexed
 * board_events table. Polling works on any Postgres (including poolers that
 * don't support LISTEN) and on serverless hosts where instances come and go.
 */
export function boardEventStream({
  boardId,
  userId,
  cursor: initialCursor,
  signal,
  pollMs = 1000,
  maxLifetimeMs = 280_000,
}: StreamOptions): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let cursor = initialCursor;
  let closed = false;

  return new ReadableStream({
    async start(controller) {
      const send = (chunk: string) => {
        if (!closed) controller.enqueue(encoder.encode(chunk));
      };
      const close = () => {
        if (closed) return;
        closed = true;
        controller.close();
      };
      signal.addEventListener("abort", close);

      const startedAt = Date.now();
      let lastAccessCheck = startedAt;
      let lastPing = startedAt;
      send(`retry: 2000\n\n`);

      while (!closed) {
        try {
          const now = Date.now();
          if (now - lastAccessCheck > 15_000) {
            lastAccessCheck = now;
            if (!(await canStillView(boardId, userId))) {
              send(`event: revoked\ndata: {}\n\n`);
              break;
            }
          }
          const events = await readEventsSince(boardId, cursor);
          for (const event of events) {
            cursor = event.id;
            send(`id: ${event.id}\ndata: ${JSON.stringify(event)}\n\n`);
          }
          if (now - lastPing > 20_000) {
            lastPing = now;
            send(`: ping\n\n`);
          }
          if (now - startedAt > maxLifetimeMs) break;
          if (events.length === 0) await new Promise((resolve) => setTimeout(resolve, pollMs));
        } catch (error) {
          console.error("board stream error", error);
          break;
        }
      }
      close();
    },
    cancel() {
      closed = true;
    },
  });
}
