"use server";

import { revalidatePath } from "next/cache";
import { signOut } from "../auth";
import * as boards from "../services/boards";
import * as invites from "../services/invites";
import * as workspaces from "../services/workspaces";
import { idSchema, tokenSchema } from "@/lib/validation";
import { run } from "./run";

export async function createWorkspace(input: unknown) {
  return run(async (uid) => {
    const workspace = await workspaces.createWorkspace(uid, input);
    revalidatePath("/", "layout");
    return { slug: workspace.slug };
  });
}

export async function renameWorkspace(input: unknown) {
  return run(async (uid) => {
    const workspace = await workspaces.renameWorkspace(uid, input);
    revalidatePath("/", "layout");
    return { name: workspace.name };
  });
}

export async function deleteWorkspace(workspaceId: string) {
  return run(async (uid) => {
    await workspaces.deleteWorkspace(uid, idSchema.parse(workspaceId));
    revalidatePath("/", "layout");
  });
}

export async function changeMemberRole(input: unknown) {
  return run(async (uid) => {
    await workspaces.changeMemberRole(uid, input);
    revalidatePath("/w/[slug]/settings", "page");
  });
}

export async function removeMember(input: unknown) {
  return run(async (uid) => {
    await workspaces.removeMember(uid, input);
    revalidatePath("/", "layout");
  });
}

export async function createInvite(input: unknown) {
  return run(async (uid) => {
    const invite = await invites.createInvite(uid, input);
    revalidatePath("/w/[slug]/settings", "page");
    return { url: invite.url, email: invite.email };
  });
}

export async function revokeInvite(inviteId: string) {
  return run(async (uid) => {
    await invites.revokeInvite(uid, idSchema.parse(inviteId));
    revalidatePath("/w/[slug]/settings", "page");
  });
}

export async function acceptInvite(token: string) {
  return run(async (uid) => {
    const result = await invites.acceptInvite(uid, tokenSchema.parse(token));
    revalidatePath("/", "layout");
    return result;
  });
}

export async function createBoard(input: unknown) {
  return run(async (uid) => {
    const board = await boards.createBoard(uid, input);
    revalidatePath("/w/[slug]", "layout");
    return { id: board.id };
  });
}

export async function renameBoard(input: unknown) {
  return run(async (uid) => {
    const board = await boards.renameBoard(uid, input);
    revalidatePath("/w/[slug]", "layout");
    return board;
  });
}

export async function deleteBoard(boardId: string) {
  return run(async (uid) => {
    await boards.deleteBoard(uid, idSchema.parse(boardId));
    revalidatePath("/w/[slug]", "layout");
  });
}

export async function signOutAction() {
  await signOut({ redirectTo: "/sign-in" });
}
