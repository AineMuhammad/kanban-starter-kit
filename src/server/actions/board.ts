"use server";

import * as content from "../services/card-content";
import * as cards from "../services/cards";
import * as columns from "../services/columns";
import { idSchema } from "@/lib/validation";
import { run } from "./run";

/**
 * Board-level mutations. None of them revalidate routes: open boards learn
 * about changes through the live event stream instead.
 */

export const createColumn = async (input: unknown) => run((uid) => columns.createColumn(uid, input));
export const renameColumn = async (input: unknown) => run((uid) => columns.renameColumn(uid, input));
export const moveColumn = async (input: unknown) => run((uid) => columns.moveColumn(uid, input));
export const deleteColumn = async (columnId: string) =>
  run((uid) => columns.deleteColumn(uid, idSchema.parse(columnId)));

export const createCard = async (input: unknown) => run((uid) => cards.createCard(uid, input));
export const moveCard = async (input: unknown) => run((uid) => cards.moveCard(uid, input));
export const updateCard = async (input: unknown) => run((uid) => cards.updateCard(uid, input));
export const deleteCard = async (cardId: string) => run((uid) => cards.deleteCard(uid, idSchema.parse(cardId)));
export const setCardAssignees = async (input: unknown) => run((uid) => cards.setCardAssignees(uid, input));
export const setCardLabels = async (input: unknown) => run((uid) => cards.setCardLabels(uid, input));

export const addChecklistItem = async (input: unknown) => run((uid) => content.addChecklistItem(uid, input));
export const updateChecklistItem = async (input: unknown) => run((uid) => content.updateChecklistItem(uid, input));
export const deleteChecklistItem = async (itemId: string) =>
  run((uid) => content.deleteChecklistItem(uid, idSchema.parse(itemId)));

export const addComment = async (input: unknown) => run((uid) => content.addComment(uid, input));
export const editComment = async (input: unknown) => run((uid) => content.editComment(uid, input));
export const deleteComment = async (commentId: string) =>
  run((uid) => content.deleteComment(uid, idSchema.parse(commentId)));

export const createLabel = async (input: unknown) => run((uid) => content.createLabel(uid, input));
export const updateLabel = async (input: unknown) => run((uid) => content.updateLabel(uid, input));
export const deleteLabel = async (labelId: string) => run((uid) => content.deleteLabel(uid, idSchema.parse(labelId)));
