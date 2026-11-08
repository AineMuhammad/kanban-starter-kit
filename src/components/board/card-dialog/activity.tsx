import { formatDistanceToNow } from "date-fns";
import { Avatar, displayName } from "@/components/ui/avatar";
import { describeActivity } from "@/lib/board/activity";
import type { ActivityDTO } from "@/lib/board/types";

export function ActivityList({ activity }: { activity: ActivityDTO[] }) {
  if (activity.length === 0) return <p className="py-4 text-center text-sm text-subtle-foreground">No activity yet.</p>;
  return (
    <ol
      className="relative space-y-4 before:absolute before:bottom-2 before:left-3 before:top-2 before:w-px before:bg-border"
      data-testid="activity"
    >
      {activity.map((entry) => {
        const actor = entry.actor ?? {
          id: "deleted",
          name: "Someone",
          email: "",
          image: null,
        };
        return (
          <li key={entry.id} className="relative flex gap-3">
            <Avatar person={actor} size="sm" />
            <p className="min-w-0 pt-0.5 text-[13px] leading-snug text-muted-foreground">
              <span className="font-medium text-foreground">{displayName(actor)}</span>{" "}
              {describeActivity(entry.type, entry.data)}
              <time dateTime={entry.createdAt} className="ml-1.5 whitespace-nowrap text-xs text-subtle-foreground">
                {formatDistanceToNow(new Date(entry.createdAt), {
                  addSuffix: true,
                })}
              </time>
            </p>
          </li>
        );
      })}
    </ol>
  );
}
