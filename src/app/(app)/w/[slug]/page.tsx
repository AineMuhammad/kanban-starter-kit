import { Columns3, LayoutGrid } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/ui/states";
import { can, roleLabels } from "@/lib/permissions";
import { listBoards } from "@/server/services/boards";
import { CreateBoardButton } from "./create-board-dialog";
import { loadWorkspace } from "./workspace";

export async function generateMetadata({ params }: PageProps<"/w/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const { workspace } = await loadWorkspace(slug);
  return { title: workspace.name };
}

export default async function WorkspacePage({ params }: PageProps<"/w/[slug]">) {
  const { slug } = await params;
  const { user, workspace } = await loadWorkspace(slug);
  const boards = await listBoards(user.id, workspace.id);
  const canCreate = can(workspace.role, "board:create");

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Boards</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {workspace.name} · You are {workspace.role === "owner" ? "an" : "a"}{" "}
            {roleLabels[workspace.role].toLowerCase()}
          </p>
        </div>
        {canCreate && boards.length > 0 ? <CreateBoardButton workspaceId={workspace.id} slug={slug} /> : null}
      </div>

      {boards.length === 0 ? (
        <EmptyState
          className="mt-8"
          icon={LayoutGrid}
          title="No boards yet"
          description={
            canCreate
              ? "Create your first board to start planning work with your team."
              : "Boards created by your team will appear here."
          }
          action={canCreate ? <CreateBoardButton workspaceId={workspace.id} slug={slug} /> : undefined}
        />
      ) : (
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {boards.map((board) => (
            <li key={board.id}>
              <Link
                href={`/w/${slug}/b/${board.id}`}
                className="group flex h-full flex-col rounded-xl border border-border bg-surface p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:border-border-strong hover:shadow-card"
              >
                <div
                  className="mb-5 grid h-24 grid-cols-3 gap-1.5 overflow-hidden rounded-lg bg-surface-muted p-2"
                  aria-hidden
                >
                  {[3, 2, 1].map((count, i) => (
                    <span key={i} className="space-y-1 rounded-md bg-column p-1">
                      {Array.from({ length: count }, (_, j) => (
                        <span key={j} className="block rounded-[3px] bg-surface p-1 shadow-xs">
                          <span
                            className="block h-1 rounded-full bg-border-strong"
                            style={{ width: `${55 + ((i + j) % 3) * 15}%` }}
                          />
                        </span>
                      ))}
                    </span>
                  ))}
                </div>
                <h2 className="truncate text-sm font-semibold group-hover:text-primary">{board.name}</h2>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Columns3 className="size-3.5" aria-hidden />
                  {board.columnCount} {board.columnCount === 1 ? "column" : "columns"} · {board.cardCount}{" "}
                  {board.cardCount === 1 ? "card" : "cards"}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
