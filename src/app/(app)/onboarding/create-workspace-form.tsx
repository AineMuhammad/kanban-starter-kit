"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/input";
import { createWorkspace } from "@/server/actions/workspace";

export function CreateWorkspaceForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="mt-6 space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const name = String(new FormData(event.currentTarget).get("name") ?? "");
        startTransition(async () => {
          const result = await createWorkspace({ name });
          if (!result.ok) return setError(result.error);
          router.push(`/w/${result.data.slug}`);
        });
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="workspace-name">Workspace name</Label>
        <Input
          id="workspace-name"
          name="name"
          placeholder="Acme Inc."
          autoFocus
          maxLength={60}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "workspace-error" : undefined}
        />
        <FieldError id="workspace-error">{error}</FieldError>
      </div>
      <Button type="submit" className="w-full" size="lg" loading={pending}>
        Create workspace
      </Button>
    </form>
  );
}
