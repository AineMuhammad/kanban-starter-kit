"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Avatar, displayName } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { roleLabels, roles, type Role } from "@/lib/permissions";
import { changeMemberRole, removeMember } from "@/server/actions/workspace";
import { selectClasses } from "./invites";

type Member = {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
  role: Role;
  joinedAt: string;
};

export function MemberList({
  workspaceId,
  members,
  currentUserId,
  canManage,
}: {
  workspaceId: string;
  members: Member[];
  currentUserId: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [removing, setRemoving] = useState<Member | null>(null);
  const leaving = removing?.id === currentUserId;

  return (
    <>
      <ul className="divide-y divide-border rounded-lg border border-border bg-surface" data-testid="member-list">
        {members.map((member) => {
          const isMe = member.id === currentUserId;
          return (
            <li key={member.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <Avatar person={member} size="md" className="ring-0" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {displayName(member)}
                  {isMe ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">(you)</span> : null}
                </p>
                <p className="truncate text-xs text-muted-foreground">{member.email}</p>
              </div>
              {canManage ? (
                <select
                  aria-label={`Role for ${displayName(member)}`}
                  value={member.role}
                  disabled={pending}
                  className={`${selectClasses} w-28`}
                  onChange={(e) => {
                    const role = e.target.value as Role;
                    startTransition(async () => {
                      const result = await changeMemberRole({
                        workspaceId,
                        userId: member.id,
                        role,
                      });
                      if (!result.ok) toast.error(result.error);
                      else toast.success(`${displayName(member)} is now ${roleLabels[role].toLowerCase()}`);
                    });
                  }}
                >
                  {roles.map((role) => (
                    <option key={role} value={role}>
                      {roleLabels[role]}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                  {roleLabels[member.role]}
                </span>
              )}
              {canManage || isMe ? (
                <Button variant="ghost" size="sm" onClick={() => setRemoving(member)}>
                  {isMe ? "Leave" : "Remove"}
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={leaving ? "Leave this workspace?" : `Remove ${removing ? displayName(removing) : ""}?`}
        description={
          leaving
            ? "You will lose access to every board in this workspace until someone invites you again."
            : "They will immediately lose access to every board, and be unassigned from their cards."
        }
        confirmLabel={leaving ? "Leave workspace" : "Remove member"}
        onConfirm={async () => {
          if (!removing) return;
          const result = await removeMember({
            workspaceId,
            userId: removing.id,
          });
          if (!result.ok) return void toast.error(result.error);
          if (leaving) router.push("/");
          else toast.success("Member removed");
        }}
      />
    </>
  );
}
