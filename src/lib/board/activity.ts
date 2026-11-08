/**
 * Activity entries store human-readable names at the time of the change, so
 * the log stays meaningful after columns, labels or people are renamed.
 */
export type ActivityPayloads = {
  "card.created": { column: string };
  "card.renamed": { from: string; to: string };
  "card.description_updated": Record<string, never>;
  "card.moved": { from: string; to: string };
  "card.due_changed": { from: string | null; to: string | null };
  "card.assignees_changed": { added: string[]; removed: string[] };
  "card.labels_changed": { added: string[]; removed: string[] };
  "checklist.added": { text: string };
  "checklist.completed": { text: string };
  "checklist.reopened": { text: string };
  "checklist.removed": { text: string };
  "comment.added": { excerpt: string };
};

export type ActivityType = keyof ActivityPayloads;

const list = (names: string[]) =>
  names.length <= 2 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

function formatDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** Sentence fragment that follows the actor's name, e.g. "moved this card from To do to Done". */
export function describeActivity(type: string, data: Record<string, unknown>): string {
  const d = data as Record<string, never>;
  switch (type as ActivityType) {
    case "card.created":
      return `added this card to ${d.column}`;
    case "card.renamed":
      return `renamed this card from “${d.from}”`;
    case "card.description_updated":
      return "updated the description";
    case "card.moved":
      return `moved this card from ${d.from} to ${d.to}`;
    case "card.due_changed":
      if (!d.to) return "removed the due date";
      return `set the due date to ${formatDate(d.to)}`;
    case "card.assignees_changed": {
      const parts = [];
      if ((d.added as string[]).length) parts.push(`assigned ${list(d.added)}`);
      if ((d.removed as string[]).length) parts.push(`unassigned ${list(d.removed)}`);
      return parts.join(" and ");
    }
    case "card.labels_changed": {
      const parts = [];
      if ((d.added as string[]).length) parts.push(`added ${list(d.added)}`);
      if ((d.removed as string[]).length) parts.push(`removed ${list(d.removed)}`);
      return `${parts.join(" and ")} ${(d.added as string[]).length + (d.removed as string[]).length === 1 ? "label" : "labels"}`;
    }
    case "checklist.added":
      return `added “${d.text}” to the checklist`;
    case "checklist.completed":
      return `completed “${d.text}”`;
    case "checklist.reopened":
      return `marked “${d.text}” incomplete`;
    case "checklist.removed":
      return `removed “${d.text}” from the checklist`;
    case "comment.added":
      return "commented";
    default:
      return "updated this card";
  }
}
