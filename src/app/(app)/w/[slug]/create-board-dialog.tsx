"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { FieldError, Input, Label } from "@/components/ui/input";
import { createBoard } from "@/server/actions/workspace";

export function CreateBoardButton({ workspaceId, slug }: { workspaceId: string; slug: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <Dialog open={open} onOpenChange={(next) => (setOpen(next), setError(null))}>
      <DialogTrigger asChild>
        <Button>
          <Plus /> New board
        </Button>
      </DialogTrigger>
      <DialogContent
        title="Create a board"
        description="Boards start with To do, In progress and Done columns."
        size="sm"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const name = String(new FormData(event.currentTarget).get("name") ?? "");
            startTransition(async () => {
              const result = await createBoard({ workspaceId, name });
              if (!result.ok) return setError(result.error);
              setOpen(false);
              router.push(`/w/${slug}/b/${result.data.id}`);
            });
          }}
        >
          <DialogBody className="space-y-1.5">
            <Label htmlFor="board-name">Board name</Label>
            <Input
              id="board-name"
              name="name"
              placeholder="Product roadmap"
              autoFocus
              required
              maxLength={80}
              aria-invalid={error ? true : undefined}
            />
            <FieldError>{error}</FieldError>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={pending}>
              Create board
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
