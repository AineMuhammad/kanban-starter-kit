"use client";

import { Eye, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { AvatarStack } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { deleteBoard, renameBoard } from "@/server/actions/workspace";
import { useBoardState, useBoardStore } from "./store";
import type { StreamStatus } from "./use-board-stream";

function LiveIndicator({ status }: { status: StreamStatus }) {
  const label = status === "live" ? "Live" : status === "connecting" ? "Connecting…" : "Reconnecting…";
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
      role="status"
      data-testid="live-status"
      data-status={status}
    >
      <span
        className={cn(
          "size-2 rounded-full",
          status === "live" ? "bg-success" : "bg-warning animate-[pulse-dot_1.2s_ease-in-out_infinite]",
        )}
        aria-hidden
      />
      <span className="hidden sm:inline">{label}</span>
      <span className="sr-only sm:hidden">{label}</span>
    </span>
  );
}

export function BoardHeader({ status, slug }: { status: StreamStatus; slug: string }) {
  const store = useBoardStore();
  const { board, members } = useBoardState();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const canRename = store.can("board:update");
  const canDelete = store.can("board:delete");

  const save = async (value: string) => {
    setEditing(false);
    const name = value.trim();
    if (!name || name === board.name) return;
    const previous = board;
    store.update((s) => ({ ...s, board: { ...s.board, name } }));
    const result = await renameBoard({ boardId: board.id, name });
    if (!result.ok) {
      store.update((s) => ({ ...s, board: previous }));
      toast.error(result.error);
    }
  };

  return (
    <div className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 px-3 pt-3 sm:px-5">
      {editing ? (
        <Input
          autoFocus
          defaultValue={board.name}
          aria-label="Board name"
          maxLength={80}
          className="h-9 w-full max-w-sm text-lg font-semibold"
          onBlur={(e) => void save(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void save(e.currentTarget.value);
            if (e.key === "Escape") setEditing(false);
          }}
        />
      ) : (
        <h1 className="-ml-1.5 flex min-w-0 max-w-full text-lg font-semibold tracking-tight">
          {canRename ? (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="min-w-0 truncate rounded-md px-1.5 text-left hover:bg-surface-hover"
              title="Rename board"
            >
              {board.name}
            </button>
          ) : (
            <span className="truncate px-1.5">{board.name}</span>
          )}
        </h1>
      )}
      <LiveIndicator status={status} />
      {store.role === "viewer" ? (
        <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
          <Eye className="size-3" aria-hidden /> View only
        </span>
      ) : null}
      <div className="ml-auto flex items-center gap-2">
        <AvatarStack people={members} max={5} size="sm" />
        {canRename || canDelete ? (
          <Menu>
            <MenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Board options">
                <MoreHorizontal />
              </Button>
            </MenuTrigger>
            <MenuContent align="end">
              {canRename ? (
                <MenuItem onSelect={() => setEditing(true)}>
                  <Pencil /> Rename board
                </MenuItem>
              ) : null}
              {canDelete ? (
                <>
                  <MenuSeparator />
                  <MenuItem danger onSelect={() => setConfirmDelete(true)}>
                    <Trash2 /> Delete board
                  </MenuItem>
                </>
              ) : null}
            </MenuContent>
          </Menu>
        ) : null}
      </div>
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete “${board.name}”?`}
        description="Every column, card, comment and activity on this board will be permanently deleted for everyone."
        confirmLabel="Delete board"
        onConfirm={async () => {
          const result = await deleteBoard(board.id);
          if (!result.ok) return void toast.error(result.error);
          toast.success("Board deleted");
          router.push(`/w/${slug}`);
        }}
      />
    </div>
  );
}
