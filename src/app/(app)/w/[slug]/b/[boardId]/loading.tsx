import { Skeleton } from "@/components/ui/states";

export default function BoardLoading() {
  return (
    <main className="flex h-[calc(100dvh-3.5rem)] flex-col" aria-busy="true" aria-label="Loading board">
      <div className="flex h-14 items-center gap-3 px-3 pt-3 sm:px-5">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-4 w-12" />
      </div>
      <div className="flex gap-1.5 px-3 py-2.5 sm:px-5">
        {[88, 72, 64].map((w) => (
          <Skeleton key={w} className={w === 88 ? "h-8 w-24" : w === 72 ? "h-8 w-20" : "h-8 w-16"} />
        ))}
      </div>
      <div className="flex gap-3 overflow-hidden px-3 pt-1 sm:px-5">
        {[4, 2, 3].map((count, i) => (
          <div key={i} className="w-[min(85vw,288px)] shrink-0 space-y-2 rounded-xl bg-column p-2">
            <Skeleton className="m-1.5 h-4 w-24" />
            {Array.from({ length: count }, (_, j) => (
              <Skeleton key={j} className="h-16 rounded-lg bg-surface" />
            ))}
          </div>
        ))}
      </div>
    </main>
  );
}
