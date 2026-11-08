"use client";

import { formatDistanceToNow } from "date-fns";
import { Check, Copy, Mail, Send } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/input";
import { roleDescriptions, roleLabels, roles, type Role } from "@/lib/permissions";
import { createInvite, revokeInvite } from "@/server/actions/workspace";

export const selectClasses =
  "h-9 rounded-md border border-border bg-surface px-2 text-sm shadow-xs hover:border-border-strong focus-visible:border-ring disabled:opacity-60";

function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-3 flex items-center gap-2 rounded-lg border border-success/30 bg-success-soft p-2 pl-3">
      <p className="min-w-0 flex-1 truncate font-mono text-xs text-success-soft-foreground" data-testid="invite-link">
        {url}
      </p>
      <Button
        size="sm"
        variant="secondary"
        onClick={async () => {
          await navigator.clipboard.writeText(url).catch(() => {});
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy link"}
      </Button>
    </div>
  );
}

export function InviteForm({ workspaceId }: { workspaceId: string }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("member");
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div>
      <form
        className="flex flex-col gap-2 sm:flex-row sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          startTransition(async () => {
            const result = await createInvite({ workspaceId, email, role });
            if (!result.ok) return setError(result.error);
            setError(null);
            setEmail("");
            setLink(result.data.url);
            toast.success(`Invite sent to ${result.data.email}`);
          });
        }}
      >
        <div className="flex-1 space-y-1.5">
          <Label htmlFor="invite-email">Email address</Label>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle-foreground"
              aria-hidden
            />
            <Input
              id="invite-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="teammate@company.com"
              className="pl-9"
              required
              aria-invalid={error ? true : undefined}
              aria-describedby="invite-error"
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="invite-role">Role</Label>
          <select
            id="invite-role"
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
            className={`${selectClasses} w-full sm:w-32`}
          >
            {roles.map((r) => (
              <option key={r} value={r}>
                {roleLabels[r]}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" loading={pending} disabled={!email.trim()}>
          {!pending && <Send />} Send invite
        </Button>
      </form>
      <p className="mt-2 text-xs text-muted-foreground">{roleDescriptions[role]}</p>
      <FieldError id="invite-error">{error}</FieldError>
      {link ? <CopyLink url={link} /> : null}
    </div>
  );
}

type Invite = { id: string; email: string; role: Role; expiresAt: string };

export function PendingInvites({ invites }: { invites: Invite[] }) {
  const [pending, startTransition] = useTransition();
  if (invites.length === 0) return null;
  return (
    <div className="mt-6">
      <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-subtle-foreground">Pending invites</h3>
      <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
        {invites.map((invite) => (
          <li key={invite.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{invite.email}</p>
              <p className="text-xs text-muted-foreground">
                {roleLabels[invite.role]} · expires{" "}
                {formatDistanceToNow(new Date(invite.expiresAt), {
                  addSuffix: true,
                })}
              </p>
            </div>
            <Button
              size="sm"
              variant="ghost"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await revokeInvite(invite.id);
                  if (!result.ok) toast.error(result.error);
                  else toast.success("Invite revoked");
                })
              }
            >
              Revoke
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
