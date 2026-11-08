"use client";

import { formatDistanceToNow } from "date-fns";
import { useState } from "react";
import { toast } from "sonner";
import { Avatar, displayName } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import type { CardDetail, CommentDTO } from "@/lib/board/types";
import { addComment, deleteComment, editComment } from "@/server/actions/board";
import { Markdown } from "../markdown";
import { useBoardStore } from "../store";

type Patch = (fn: (detail: CardDetail) => CardDetail) => void;

function timeAgo(iso: string) {
  return formatDistanceToNow(new Date(iso), { addSuffix: true });
}

function CommentItem({ comment, patch }: { comment: CommentDTO; patch: Patch }) {
  const store = useBoardStore();
  const [editing, setEditing] = useState<string | null>(null);
  const isAuthor = comment.author?.id === store.userId && store.can("comment:create");
  const canDelete = isAuthor || store.can("comment:moderate");
  const pending = comment.id.startsWith("temp-");
  const edited =
    comment.updatedAt !== comment.createdAt &&
    new Date(comment.updatedAt).getTime() - new Date(comment.createdAt).getTime() > 1000;

  const save = async () => {
    if (editing === null || !editing.trim()) return;
    const body = editing;
    setEditing(null);
    patch((d) => ({
      ...d,
      comments: d.comments.map((c) => (c.id === comment.id ? { ...c, body } : c)),
    }));
    const result = await editComment({ commentId: comment.id, body });
    if (!result.ok) {
      patch((d) => ({
        ...d,
        comments: d.comments.map((c) => (c.id === comment.id ? comment : c)),
      }));
      toast.error(result.error);
    }
  };

  const remove = async () => {
    patch((d) => ({
      ...d,
      comments: d.comments.filter((c) => c.id !== comment.id),
    }));
    const result = await deleteComment(comment.id);
    if (!result.ok) {
      patch((d) => ({
        ...d,
        comments: [comment, ...d.comments].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      }));
      toast.error(result.error);
    }
  };

  const author = comment.author ?? {
    id: "deleted",
    name: "Deleted user",
    email: "",
    image: null,
  };
  return (
    <li className="flex gap-3" data-testid="comment">
      <Avatar person={author} size="md" className="ring-0" />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-2 text-[13px]">
          <span className="font-semibold">{displayName(author)}</span>
          <time dateTime={comment.createdAt} className="text-xs text-subtle-foreground">
            {pending ? "Sending…" : timeAgo(comment.createdAt)}
            {edited ? " · edited" : ""}
          </time>
        </p>
        {editing !== null ? (
          <div className="mt-1.5 space-y-2">
            <Textarea
              autoFocus
              value={editing}
              onChange={(e) => setEditing(e.target.value)}
              aria-label="Edit comment"
              maxLength={5000}
            />
            <div className="flex gap-1.5">
              <Button size="sm" onClick={() => void save()} disabled={!editing.trim()}>
                Save
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="mt-1 rounded-lg rounded-tl-sm border border-border bg-surface px-3 py-2">
              <Markdown>{comment.body}</Markdown>
            </div>
            {!pending && (isAuthor || canDelete) ? (
              <div className="mt-1 flex gap-3 text-xs text-muted-foreground">
                {isAuthor ? (
                  <button
                    type="button"
                    className="hover:text-foreground hover:underline"
                    onClick={() => setEditing(comment.body)}
                  >
                    Edit
                  </button>
                ) : null}
                {canDelete ? (
                  <button
                    type="button"
                    className="hover:text-danger-soft-foreground hover:underline"
                    onClick={() => void remove()}
                  >
                    Delete
                  </button>
                ) : null}
              </div>
            ) : null}
          </>
        )}
      </div>
    </li>
  );
}

export function Comments({ cardId, comments, patch }: { cardId: string; comments: CommentDTO[]; patch: Patch }) {
  const store = useBoardStore();
  const [body, setBody] = useState("");
  const me = store.getState().members.find((m) => m.id === store.userId);
  const canComment = store.can("comment:create");

  const submit = async () => {
    const value = body.trim();
    if (!value || !me) return;
    setBody("");
    const now = new Date().toISOString();
    const temp: CommentDTO = {
      id: `temp-${crypto.randomUUID()}`,
      body: value,
      createdAt: now,
      updatedAt: now,
      author: me,
    };
    patch((d) => ({ ...d, comments: [temp, ...d.comments] }));
    const result = await addComment({ cardId, body: value });
    if (!result.ok) {
      patch((d) => ({
        ...d,
        comments: d.comments.filter((c) => c.id !== temp.id),
      }));
      setBody(value);
      toast.error(result.error);
    }
  };

  return (
    <div className="space-y-5">
      {canComment && me ? (
        <form
          className="flex gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <Avatar person={me} size="md" className="ring-0" />
          <div className="min-w-0 flex-1 space-y-2">
            <Textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void submit();
              }}
              placeholder="Write a comment…"
              aria-label="Write a comment"
              maxLength={5000}
              className="min-h-[72px]"
            />
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-subtle-foreground">Markdown supported</span>
              <Button type="submit" size="sm" disabled={!body.trim()}>
                Comment
              </Button>
            </div>
          </div>
        </form>
      ) : null}
      {comments.length === 0 ? (
        <p className="py-4 text-center text-sm text-subtle-foreground">
          No comments yet{canComment ? ". Start the conversation." : "."}
        </p>
      ) : (
        <ul className="space-y-4">
          {comments.map((comment) => (
            <CommentItem key={comment.id} comment={comment} patch={patch} />
          ))}
        </ul>
      )}
    </div>
  );
}
