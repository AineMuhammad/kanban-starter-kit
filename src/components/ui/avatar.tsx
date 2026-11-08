import { cn } from "@/lib/cn";

type Person = {
  id: string;
  name: string | null;
  email: string;
  image?: string | null;
};

const tones = [
  "bg-[#e0e7ff] text-[#3730a3]",
  "bg-[#dcfce7] text-[#166534]",
  "bg-[#fef3c7] text-[#92400e]",
  "bg-[#fce7f3] text-[#9d174d]",
  "bg-[#e0f2fe] text-[#075985]",
  "bg-[#f3e8ff] text-[#6b21a8]",
  "bg-[#ffedd5] text-[#9a3412]",
  "bg-[#ccfbf1] text-[#115e59]",
];

function toneFor(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return tones[Math.abs(hash) % tones.length];
}

export function initials(person: Pick<Person, "name" | "email">) {
  const source = person.name?.trim() || person.email;
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (person.name ? (parts[1]?.[0] ?? "") : "")).toUpperCase();
}

export const displayName = (person: Pick<Person, "name" | "email">) => person.name?.trim() || person.email;

const sizes = {
  xs: "size-5 text-[9px]",
  sm: "size-6 text-[10px]",
  md: "size-8 text-xs",
  lg: "size-10 text-sm",
};

export function Avatar({
  person,
  size = "md",
  className,
}: {
  person: Person;
  size?: keyof typeof sizes;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "relative inline-grid shrink-0 select-none place-items-center overflow-hidden rounded-full font-semibold ring-2 ring-surface",
        sizes[size],
        !person.image && toneFor(person.id),
        className,
      )}
      title={displayName(person)}
    >
      {person.image ? (
        // eslint-disable-next-line @next/next/no-img-element -- remote avatars of unknown size
        <img src={person.image} alt="" className="size-full object-cover" referrerPolicy="no-referrer" />
      ) : (
        <span aria-hidden>{initials(person)}</span>
      )}
      <span className="sr-only">{displayName(person)}</span>
    </span>
  );
}

export function AvatarStack({
  people,
  max = 3,
  size = "sm",
}: {
  people: Person[];
  max?: number;
  size?: keyof typeof sizes;
}) {
  const shown = people.slice(0, max);
  const rest = people.length - shown.length;
  return (
    <span className="flex -space-x-1">
      {shown.map((person) => (
        <Avatar key={person.id} person={person} size={size} />
      ))}
      {rest > 0 ? (
        <span
          className={cn(
            "inline-grid place-items-center rounded-full bg-surface-muted font-medium text-muted-foreground ring-2 ring-surface",
            sizes[size],
          )}
        >
          +{rest}
        </span>
      ) : null}
    </span>
  );
}
