import { AppHeader } from "@/components/shell/app-header";
import { WorkspaceNav } from "@/components/shell/workspace-nav";
import { WorkspaceSwitcher } from "@/components/shell/workspace-switcher";
import { listWorkspaces } from "@/server/services/workspaces";
import { loadWorkspace } from "./workspace";

export default async function WorkspaceLayout({ children, params }: LayoutProps<"/w/[slug]">) {
  const { slug } = await params;
  const { user, workspace } = await loadWorkspace(slug);
  const workspaces = await listWorkspaces(user.id);
  return (
    <>
      <AppHeader user={user} home={`/w/${slug}`}>
        <WorkspaceSwitcher current={workspace} workspaces={workspaces} />
        <WorkspaceNav slug={slug} />
      </AppHeader>
      {children}
    </>
  );
}
