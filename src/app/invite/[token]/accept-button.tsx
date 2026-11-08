"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/input";
import { acceptInvite } from "@/server/actions/workspace";

export function AcceptInviteButton({ token }: { token: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="mt-6 space-y-2">
      <Button
        size="lg"
        className="w-full"
        loading={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await acceptInvite(token);
            if (!result.ok) return setError(result.error);
            router.push(`/w/${result.data.slug}`);
          })
        }
      >
        Accept invite
      </Button>
      <FieldError>{error}</FieldError>
    </div>
  );
}
