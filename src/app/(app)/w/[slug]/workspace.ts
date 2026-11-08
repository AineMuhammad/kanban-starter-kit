import { notFound } from "next/navigation";
import { cache } from "react";
import { AppError } from "@/server/errors";
import { requireUser } from "@/server/session";
import { getWorkspaceBySlug } from "@/server/services/workspaces";

/** Resolves the signed-in user and their membership of the workspace in the URL. */
export const loadWorkspace = cache(async (slug: string) => {
  const user = await requireUser(`/w/${slug}`);
  try {
    const workspace = await getWorkspaceBySlug(user.id, slug);
    return { user, workspace };
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound();
    throw error;
  }
});
