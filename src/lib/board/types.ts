import type { Role } from "@/lib/permissions";
import type { LabelColor } from "./labels";

export type MemberDTO = {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
  role: Role;
};

export type LabelDTO = { id: string; name: string; color: LabelColor };

export type ColumnDTO = {
  id: string;
  name: string;
  position: string;
  version: number;
};

/** Everything a card tile on the board needs. Details load when the card opens. */
export type CardSummary = {
  id: string;
  columnId: string;
  title: string;
  position: string;
  /** ISO date (YYYY-MM-DD) without a time zone. */
  dueDate: string | null;
  hasDescription: boolean;
  assigneeIds: string[];
  labelIds: string[];
  checklist: { done: number; total: number };
  commentCount: number;
  version: number;
};

export type BoardDTO = { id: string; name: string; workspaceId: string };

export type BoardSnapshot = {
  board: BoardDTO;
  columns: ColumnDTO[];
  cards: CardSummary[];
  labels: LabelDTO[];
  members: MemberDTO[];
  /** Id of the latest event already reflected in this snapshot. */
  cursor: number;
};

/**
 * Events carry full entity snapshots, so applying one is idempotent and the
 * newest version always wins regardless of how many times it arrives.
 */
export type BoardEvent =
  | { type: "board.updated"; board: BoardDTO }
  | { type: "board.deleted"; boardId: string }
  | { type: "column.upserted"; column: ColumnDTO }
  | { type: "column.deleted"; columnId: string }
  | { type: "card.upserted"; card: CardSummary }
  | { type: "card.deleted"; cardId: string }
  | { type: "label.upserted"; label: LabelDTO }
  | { type: "label.deleted"; labelId: string }
  | { type: "members.changed"; members: MemberDTO[] };

export type StreamedEvent = BoardEvent & { id: number; actorId: string | null };

export type ChecklistItemDTO = {
  id: string;
  text: string;
  done: boolean;
  position: string;
};

export type CommentDTO = {
  id: string;
  body: string;
  createdAt: string;
  updatedAt: string;
  author: {
    id: string;
    name: string | null;
    email: string;
    image: string | null;
  } | null;
};

export type ActivityDTO = {
  id: string;
  type: string;
  data: Record<string, unknown>;
  createdAt: string;
  actor: {
    id: string;
    name: string | null;
    email: string;
    image: string | null;
  } | null;
};

export type CardDetail = {
  card: CardSummary & {
    description: string;
    createdAt: string;
    createdBy: string | null;
  };
  checklist: ChecklistItemDTO[];
  comments: CommentDTO[];
  activity: ActivityDTO[];
};
