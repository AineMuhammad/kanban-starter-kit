import Link from "next/link";
import type { ReactNode } from "react";
import type { CurrentUser } from "@/server/session";
import { LogoMark } from "./logo";
import { UserMenu } from "./user-menu";

/** Top bar shared by every signed-in screen. */
export function AppHeader({ user, home = "/", children }: { user: CurrentUser; home?: string; children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface/85 backdrop-blur supports-[backdrop-filter]:bg-surface/70">
      <div className="flex h-14 items-center gap-2 px-3 sm:px-5">
        <Link href={home} className="rounded-lg" aria-label="Home">
          <LogoMark />
        </Link>
        <span className="text-border-strong select-none" aria-hidden>
          /
        </span>
        <div className="flex min-w-0 flex-1 items-center gap-1">{children}</div>
        <UserMenu user={user} />
      </div>
    </header>
  );
}
