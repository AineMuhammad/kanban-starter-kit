"use client";

import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import { Button, buttonClasses } from "./button";

export function ErrorView({ reset, title = "Something went wrong" }: { reset?: () => void; title?: string }) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-20">
      <div role="alert" className="max-w-sm text-center">
        <span className="mx-auto mb-4 grid size-11 place-items-center rounded-xl bg-danger-soft text-danger-soft-foreground">
          <AlertTriangle className="size-5" aria-hidden />
        </span>
        <h1 className="text-base font-semibold">{title}</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          An unexpected error occurred. Try again, or head back home.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          {reset ? <Button onClick={reset}>Try again</Button> : null}
          <Link href="/" className={buttonClasses({ variant: "secondary" })}>
            Go home
          </Link>
        </div>
      </div>
    </main>
  );
}
