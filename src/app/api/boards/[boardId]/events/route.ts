import { idSchema } from "@/lib/validation";
import { boardEventStream, canStillView } from "@/server/realtime";
import { getCurrentUser } from "@/server/session";

export const maxDuration = 300;

export async function GET(request: Request, { params }: RouteContext<"/api/boards/[boardId]/events">) {
  const parsed = idSchema.safeParse((await params).boardId);
  if (!parsed.success) return new Response("Not found", { status: 404 });
  const boardId = parsed.data;
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  if (!(await canStillView(boardId, user.id))) return new Response("Not found", { status: 404 });

  // EventSource sends Last-Event-ID on reconnect; the first connect passes the snapshot cursor.
  const raw = request.headers.get("last-event-id") ?? new URL(request.url).searchParams.get("cursor") ?? "0";
  const cursor = Number.parseInt(raw, 10);

  const stream = boardEventStream({
    boardId,
    userId: user.id,
    cursor: Number.isFinite(cursor) && cursor >= 0 ? cursor : 0,
    signal: request.signal,
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
