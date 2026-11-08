import type { ActivityPayloads, ActivityType } from "@/lib/board/activity";
import type { Executor } from "./db";
import { cardActivities } from "./db/schema";

export async function logActivity<T extends ActivityType>(
  tx: Executor,
  cardId: string,
  actorId: string,
  type: T,
  data: ActivityPayloads[T],
) {
  await tx.insert(cardActivities).values({ cardId, actorId, type, data });
}
