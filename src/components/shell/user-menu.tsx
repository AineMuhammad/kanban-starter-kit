"use client";

import { LogOut } from "lucide-react";
import { Avatar, displayName } from "@/components/ui/avatar";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { signOutAction } from "@/server/actions/workspace";
import type { CurrentUser } from "@/server/session";
import { ThemeMenuItems } from "./theme";

export function UserMenu({ user }: { user: CurrentUser }) {
  return (
    <Menu>
      <MenuTrigger className="rounded-full" aria-label="Account menu">
        <Avatar person={user} size="md" className="ring-0" />
      </MenuTrigger>
      <MenuContent align="end" className="w-60">
        <div className="px-2 py-2">
          <p className="truncate text-[13px] font-medium">{displayName(user)}</p>
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
        </div>
        <MenuSeparator />
        <ThemeMenuItems />
        <MenuSeparator />
        <MenuItem onSelect={() => void signOutAction()}>
          <LogOut /> Sign out
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
