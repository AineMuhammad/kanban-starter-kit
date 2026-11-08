import { z } from "zod";
import { labelColors } from "@/lib/board/labels";
import { roles } from "@/lib/permissions";

/** Shared input schemas. The server parses every action input with these. */

const id = z.string().min(1).max(64);
const name = (max: number) => z.string().trim().min(1, "Required").max(max, `Must be ${max} characters or fewer`);

export const placementSchema = z.object({
  afterId: id.nullable().optional(),
  beforeId: id.nullable().optional(),
});

export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the YYYY-MM-DD format")
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), "Invalid date");

export const workspaceNameSchema = name(60);

export const createWorkspaceSchema = z.object({ name: workspaceNameSchema });
export const renameWorkspaceSchema = z.object({
  workspaceId: id,
  name: workspaceNameSchema,
});

export const inviteSchema = z.object({
  workspaceId: id,
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(254),
  role: z.enum(roles),
});

export const changeRoleSchema = z.object({
  workspaceId: id,
  userId: id,
  role: z.enum(roles),
});
export const removeMemberSchema = z.object({ workspaceId: id, userId: id });

export const createBoardSchema = z.object({ workspaceId: id, name: name(80) });
export const renameBoardSchema = z.object({ boardId: id, name: name(80) });

/** Clients may choose the id of new items so optimistic inserts keep their identity. */
const clientId = z.uuid().optional();

export const createColumnSchema = z.object({
  id: clientId,
  boardId: id,
  name: name(60),
});
export const renameColumnSchema = z.object({ columnId: id, name: name(60) });
export const moveColumnSchema = z.object({
  columnId: id,
  placement: placementSchema,
});

export const createCardSchema = z.object({
  id: clientId,
  columnId: id,
  title: name(200),
});
export const moveCardSchema = z.object({
  cardId: id,
  toColumnId: id,
  placement: placementSchema,
});
export const updateCardSchema = z.object({
  cardId: id,
  title: name(200).optional(),
  description: z.string().max(20_000, "Description is too long").optional(),
  dueDate: isoDate.nullable().optional(),
});
export const setCardMembersSchema = z.object({
  cardId: id,
  userIds: z.array(id).max(50),
});
export const setCardLabelsSchema = z.object({
  cardId: id,
  labelIds: z.array(id).max(50),
});

export const labelSchema = z.object({
  boardId: id,
  name: name(30),
  color: z.enum(labelColors),
});
export const updateLabelSchema = z.object({
  labelId: id,
  name: name(30),
  color: z.enum(labelColors),
});

export const addChecklistItemSchema = z.object({ cardId: id, text: name(300) });
export const updateChecklistItemSchema = z.object({
  itemId: id,
  text: name(300).optional(),
  done: z.boolean().optional(),
});

export const commentBodySchema = z.string().trim().min(1, "Comment can't be empty").max(5000);
export const addCommentSchema = z.object({
  cardId: id,
  body: commentBodySchema,
});
export const editCommentSchema = z.object({
  commentId: id,
  body: commentBodySchema,
});

export const idSchema = id;
export const tokenSchema = z.string().min(16).max(200);
