import { Clock, MailX, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/shell/logo";
import { displayName } from "@/components/ui/avatar";
import { buttonClasses } from "@/components/ui/button";
import { roleLabels } from "@/lib/permissions";
import { getCurrentUser } from "@/server/session";
import { inspectInvite } from "@/server/services/invites";
import { AcceptInviteButton } from "./accept-button";

export const metadata: Metadata = {
  title: "Join workspace",
  robots: { index: false },
};

function Shell({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-16 items-center px-5">
        <Link href="/" className="rounded-lg">
          <Logo />
        </Link>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pt-10 sm:items-center sm:pt-0">
        <div className="w-full max-w-sm rounded-xl border border-border bg-surface p-7 text-center shadow-card">
          <span className="mx-auto mb-5 grid size-12 place-items-center rounded-xl bg-primary-soft text-primary-soft-foreground">
            {icon}
          </span>
          <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
          <div className="mt-2 text-sm text-muted-foreground">{children}</div>
        </div>
      </main>
    </div>
  );
}

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const invite = await inspectInvite(token);
  const user = await getCurrentUser();
  const signInHref = `/sign-in?callbackUrl=${encodeURIComponent(`/invite/${token}`)}`;

  if (invite.status === "invalid") {
    return (
      <Shell icon={<MailX className="size-6" />} title="Invite not found">
        This invite link is invalid or was revoked. Ask a workspace owner for a new one.
      </Shell>
    );
  }
  if (invite.status === "expired" || invite.status === "used") {
    return (
      <Shell
        icon={<Clock className="size-6" />}
        title={invite.status === "expired" ? "This invite has expired" : "This invite was already used"}
      >
        <p>Ask an owner of {invite.workspace.name} to send you a new invite.</p>
        {user ? (
          <Link href="/" className={`${buttonClasses({ variant: "secondary" })} mt-6 w-full`}>
            Go to my workspaces
          </Link>
        ) : null}
      </Shell>
    );
  }

  const emailMatches = user?.email.toLowerCase() === invite.email.toLowerCase();
  return (
    <Shell icon={<Users className="size-6" />} title={`Join ${invite.workspace.name}`}>
      <p>
        You&apos;ve been invited to join as {invite.role === "owner" ? "an" : "a"}{" "}
        <span className="font-medium text-foreground">{roleLabels[invite.role].toLowerCase()}</span>.
      </p>
      {!user ? (
        <>
          <p className="mt-1">Sign in as {invite.email} to accept.</p>
          <Link href={signInHref} className={`${buttonClasses({ size: "lg" })} mt-6 w-full`}>
            Sign in to accept
          </Link>
        </>
      ) : emailMatches ? (
        <AcceptInviteButton token={token} />
      ) : (
        <div
          role="alert"
          className="mt-5 rounded-md border border-warning/30 bg-warning-soft px-3 py-2.5 text-left text-[13px] text-warning-soft-foreground"
        >
          This invite is for <strong>{invite.email}</strong>, but you&apos;re signed in as{" "}
          <strong>{displayName(user)}</strong> ({user.email}). Sign out and sign in with the invited address.
        </div>
      )}
    </Shell>
  );
}
