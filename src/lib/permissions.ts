export const roles = ["owner", "member", "viewer"] as const;
export type Role = (typeof roles)[number];

/**
 * Single source of truth for who can do what. The server enforces it on every
 * mutation; the client only uses it to hide controls.
 */
const policy = {
  "workspace:view": ["owner", "member", "viewer"],
  "workspace:update": ["owner"],
  "workspace:delete": ["owner"],
  "members:manage": ["owner"],
  "board:view": ["owner", "member", "viewer"],
  "board:create": ["owner", "member"],
  "board:update": ["owner", "member"],
  "board:delete": ["owner"],
  /** Columns, cards, labels, checklists, assignees. */
  "board:edit-content": ["owner", "member"],
  "comment:create": ["owner", "member"],
  /** Edit or delete someone else's comment. */
  "comment:moderate": ["owner"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof policy;

export function can(role: Role | null | undefined, permission: Permission): boolean {
  if (!role) return false;
  return (policy[permission] as readonly Role[]).includes(role);
}

export const roleLabels: Record<Role, string> = {
  owner: "Owner",
  member: "Member",
  viewer: "Viewer",
};

export const roleDescriptions: Record<Role, string> = {
  owner: "Full access, including members, invites and deleting boards.",
  member: "Create and edit boards, cards and comments.",
  viewer: "Read-only access to every board in the workspace.",
};
