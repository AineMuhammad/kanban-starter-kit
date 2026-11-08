import type { Metadata } from "next";
import { AppHeader } from "@/components/shell/app-header";
import { requireUser } from "@/server/session";
import { listWorkspaces } from "@/server/services/workspaces";
import { CreateWorkspaceForm } from "./create-workspace-form";

export const metadata: Metadata = { title: "Create a workspace" };

export default async function OnboardingPage() {
  const user = await requireUser("/onboarding");
  const workspaces = await listWorkspaces(user.id);
  const first = workspaces.length === 0;
  return (
    <>
      <AppHeader user={user}>
        <span className="text-sm font-medium">{first ? "Get started" : "New workspace"}</span>
      </AppHeader>
      <main className="flex flex-1 items-start justify-center px-4 py-12 sm:py-20">
        <div className="w-full max-w-md rounded-xl border border-border bg-surface p-6 shadow-card sm:p-8">
          <p className="text-xs font-medium uppercase tracking-wider text-primary">
            {first ? "Step 1 of 1" : "Workspace"}
          </p>
          <h1 className="mt-2 text-xl font-semibold tracking-tight">
            {first
              ? `Welcome${user.name ? `, ${user.name.split(" ")[0]}` : ""}! Name your workspace`
              : "Create a new workspace"}
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            A workspace holds your team&apos;s boards and members. You can rename it at any time.
          </p>
          <CreateWorkspaceForm />
        </div>
      </main>
    </>
  );
}
