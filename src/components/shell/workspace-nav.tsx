"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

export function WorkspaceNav({ slug }: { slug: string }) {
  const pathname = usePathname();
  const items = [
    {
      href: `/w/${slug}`,
      label: "Boards",
      active: pathname === `/w/${slug}` || pathname.startsWith(`/w/${slug}/b/`),
    },
    {
      href: `/w/${slug}/settings`,
      label: "Members",
      active: pathname.startsWith(`/w/${slug}/settings`),
    },
  ];
  return (
    <nav aria-label="Workspace" className="ml-1 hidden items-center gap-0.5 sm:flex">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
          className={cn(
            "rounded-md px-2.5 py-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground",
            item.active && "text-foreground",
          )}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
