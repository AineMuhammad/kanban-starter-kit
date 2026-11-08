import { MailCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Check your email" };

export default function CheckEmailPage() {
  const devInbox = process.env.NODE_ENV !== "production";
  return (
    <div className="rounded-xl border border-border bg-surface p-6 text-center shadow-card sm:p-8">
      <span className="mx-auto mb-5 grid size-12 place-items-center rounded-xl bg-primary-soft text-primary-soft-foreground">
        <MailCheck className="size-6" aria-hidden />
      </span>
      <h1 className="text-xl font-semibold tracking-tight">Check your email</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        We sent you a sign-in link. It expires in one hour. You can close this tab once you&apos;ve clicked it.
      </p>
      {devInbox ? (
        <p className="mt-4 rounded-md bg-surface-muted px-3 py-2 text-xs text-muted-foreground">
          Developing locally? Open Mailpit at <span className="font-mono">localhost:8026</span>, or check the server
          console if EMAIL_SERVER is empty.
        </p>
      ) : null}
      <Link href="/sign-in" className="mt-6 inline-block text-[13px] font-medium text-primary hover:underline">
        Use a different email
      </Link>
    </div>
  );
}
