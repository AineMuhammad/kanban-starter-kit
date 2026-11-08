import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BoardView } from "@/components/board/board-view";
import type { Role } from "@/lib/permissions";
import { AppError } from "@/server/errors";
import { getBoardSnapshot } from "@/server/services/boards";
import { loadWorkspace } from "../../workspace";

async function loadBoard(slug: string, boardId: string) {
  const { user, workspace } = await loadWorkspace(slug);
  try {
    const snapshot = await getBoardSnapshot(user.id, boardId);
    if (snapshot.board.workspaceId !== workspace.id) notFound();
    return { user, snapshot };
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound();
    throw error;
  }
}

export async function generateMetadata({ params }: PageProps<"/w/[slug]/b/[boardId]">): Promise<Metadata> {
  const { slug, boardId } = await params;
  const { snapshot } = await loadBoard(slug, boardId);
  return { title: snapshot.board.name };
}

export default async function BoardPage({ params }: PageProps<"/w/[slug]/b/[boardId]">) {
  const { slug, boardId } = await params;
  const { user, snapshot } = await loadBoard(slug, boardId);
  const { role, ...data } = snapshot;
  // Remount on board change so the store starts from the new snapshot.
  return <BoardView key={boardId} snapshot={data} role={role as Role} userId={user.id} slug={slug} />;
}
