import { idSchema } from "@/lib/validation";
import { jsonRoute } from "@/server/http";
import { getBoardSnapshot } from "@/server/services/boards";

/** Used to resync after a failed optimistic update or a dropped stream. */
export async function GET(_request: Request, { params }: RouteContext<"/api/boards/[boardId]/snapshot">) {
  const { boardId } = await params;
  return jsonRoute((userId) => getBoardSnapshot(userId, idSchema.parse(boardId)));
}
