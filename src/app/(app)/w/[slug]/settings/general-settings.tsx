"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FieldError, Input, Label } from "@/components/ui/input";
import { deleteWorkspace, renameWorkspace } from "@/server/actions/workspace";

export function GeneralSettings({ workspaceId, name }: { workspaceId: string; name: string }) {
  const [value, setValue] = useState(name);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="flex max-w-md flex-col gap-2 sm:flex-row sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const result = await renameWorkspace({ workspaceId, name: value });
          if (!result.ok) return setError(result.error);
          setError(null);
          toast.success("Workspace renamed");
        });
      }}
    >
      <div className="flex-1 space-y-1.5">
        <Label htmlFor="ws-name">Workspace name</Label>
        <Input
          id="ws-name"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          maxLength={60}
          aria-invalid={error ? true : undefined}
        />
        <FieldError>{error}</FieldError>
      </div>
      <Button type="submit" variant="secondary" loading={pending} disabled={!value.trim() || value.trim() === name}>
        Save
      </Button>
    </form>
  );
}

export function DangerZone({ workspaceId, name }: { workspaceId: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-danger/30 bg-danger-soft/40 p-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-[13px] text-muted-foreground">Permanently delete {name} and all of its boards.</p>
      <Button variant="danger" size="sm" onClick={() => setOpen(true)}>
        Delete workspace
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Delete ${name}?`}
        description="All boards, cards, comments and members will be removed. This cannot be undone."
        confirmLabel="Delete workspace"
        onConfirm={async () => {
          const result = await deleteWorkspace(workspaceId);
          if (!result.ok) return void toast.error(result.error);
          router.push("/");
        }}
      />
    </div>
  );
}
