"use client";

import { Check, ChevronsUpDown, LayoutGrid, Plus, Users } from "lucide-react";
import Link from "next/link";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { roleLabels } from "@/lib/permissions";
import type { WorkspaceSummary } from "@/server/services/workspaces";

function WorkspaceBadge({ name }: { name: string }) {
  return (
    <span
      className="grid size-6 shrink-0 place-items-center rounded-md bg-foreground text-[11px] font-semibold text-background"
      aria-hidden
    >
      {name.trim()[0]?.toUpperCase()}
    </span>
  );
}

export function WorkspaceSwitcher({
  current,
  workspaces,
}: {
  current: WorkspaceSummary;
  workspaces: WorkspaceSummary[];
}) {
  return (
    <Menu>
      <MenuTrigger className="flex h-8 min-w-0 items-center gap-2 rounded-md px-1.5 text-sm font-medium transition-colors hover:bg-surface-hover data-[state=open]:bg-surface-hover">
        <WorkspaceBadge name={current.name} />
        <span className="max-w-[9rem] truncate sm:max-w-[14rem]">{current.name}</span>
        <ChevronsUpDown className="size-3.5 text-subtle-foreground" aria-hidden />
        <span className="sr-only">Switch workspace</span>
      </MenuTrigger>
      <MenuContent className="w-64">
        {/* The header nav is hidden on small screens, so it lives here instead. */}
        <div className="sm:hidden">
          <MenuItem asChild>
            <Link href={`/w/${current.slug}`}>
              <LayoutGrid /> Boards
            </Link>
          </MenuItem>
          <MenuItem asChild>
            <Link href={`/w/${current.slug}/settings`}>
              <Users /> Members
            </Link>
          </MenuItem>
          <MenuSeparator />
        </div>
        <MenuLabel>Workspaces</MenuLabel>
        {workspaces.map((workspace) => (
          <MenuItem key={workspace.id} asChild>
            <Link href={`/w/${workspace.slug}`} className="h-9!">
              <WorkspaceBadge name={workspace.name} />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{workspace.name}</span>
                <span className="block text-[11px] text-subtle-foreground">{roleLabels[workspace.role]}</span>
              </span>
              {workspace.id === current.id ? <Check className="text-primary!" aria-label="Current" /> : null}
            </Link>
          </MenuItem>
        ))}
        <MenuSeparator />
        <MenuItem asChild>
          <Link href="/onboarding">
            <Plus /> Create workspace
          </Link>
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
