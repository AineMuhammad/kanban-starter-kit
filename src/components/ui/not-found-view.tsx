import { SearchX } from "lucide-react";
import Link from "next/link";
import { buttonClasses } from "./button";

export function NotFoundView({ what = "page" }: { what?: string }) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-20">
      <div className="max-w-sm text-center">
        <span className="mx-auto mb-4 grid size-11 place-items-center rounded-xl border border-border bg-surface shadow-xs">
          <SearchX className="size-5 text-muted-foreground" aria-hidden />
        </span>
        <h1 className="text-base font-semibold">This {what} could not be found</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          It may have been deleted, or you may not have access to it.
        </p>
        <Link href="/" className={`${buttonClasses({ variant: "secondary" })} mt-6`}>
          Go home
        </Link>
      </div>
    </main>
  );
}
