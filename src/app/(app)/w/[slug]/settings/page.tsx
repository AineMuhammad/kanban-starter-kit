import type { Metadata } from "next";
import { can } from "@/lib/permissions";
import { listPendingInvites } from "@/server/services/invites";
import { listMembers } from "@/server/services/workspaces";
import { loadWorkspace } from "../workspace";
import { DangerZone, GeneralSettings } from "./general-settings";
import { InviteForm, PendingInvites } from "./invites";
import { MemberList } from "./member-list";

export const metadata: Metadata = { title: "Members & settings" };

function Section({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 border-t border-border py-8 first:border-t-0 first:pt-0 md:grid-cols-[220px_1fr] md:gap-10">
      <div>
        <h2 className="text-sm font-semibold">{title}</h2>
        <p className="mt-1 text-[13px] text-muted-foreground">{description}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export default async function SettingsPage({ params }: PageProps<"/w/[slug]/settings">) {
  const { slug } = await params;
  const { user, workspace } = await loadWorkspace(slug);
  const isOwner = can(workspace.role, "members:manage");
  const [members, invites] = await Promise.all([
    listMembers(user.id, workspace.id),
    isOwner ? listPendingInvites(user.id, workspace.id) : Promise.resolve([]),
  ]);

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="text-2xl font-semibold tracking-tight">Members & settings</h1>
      <p className="mt-1 text-sm text-muted-foreground">Manage who can access {workspace.name} and what they can do.</p>
      <div className="mt-10">
        {isOwner ? (
          <Section
            title="Invite people"
            description="Invites are sent by email and expire after 7 days. You can also copy the link."
          >
            <InviteForm workspaceId={workspace.id} />
            <PendingInvites
              invites={invites.map((i) => ({
                ...i,
                expiresAt: i.expiresAt.toISOString(),
              }))}
            />
          </Section>
        ) : null}
        <Section
          title="Members"
          description={`${members.length} ${members.length === 1 ? "person has" : "people have"} access to this workspace.`}
        >
          <MemberList workspaceId={workspace.id} members={members} currentUserId={user.id} canManage={isOwner} />
        </Section>
        {isOwner ? (
          <>
            <Section title="General" description="The workspace name is shown to every member.">
              <GeneralSettings workspaceId={workspace.id} name={workspace.name} />
            </Section>
            <Section title="Danger zone" description="Deleting a workspace removes every board in it for everyone.">
              <DangerZone workspaceId={workspace.id} name={workspace.name} />
            </Section>
          </>
        ) : null}
      </div>
    </main>
  );
}
