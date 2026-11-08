import { idSchema } from "@/lib/validation";
import { jsonRoute } from "@/server/http";
import { getCardDetail } from "@/server/services/cards";

export async function GET(_request: Request, { params }: RouteContext<"/api/cards/[cardId]">) {
  const { cardId } = await params;
  return jsonRoute((userId) => getCardDetail(userId, idSchema.parse(cardId)));
}
