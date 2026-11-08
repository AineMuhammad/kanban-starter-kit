import { ArrowRight, GripVertical, KeyRound, ListFilter, ShieldCheck, Users, Zap } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo, PRODUCT_NAME } from "@/components/shell/logo";
import { buttonClasses } from "@/components/ui/button";
import { getCurrentUser } from "@/server/session";
import { firstWorkspaceSlug } from "@/server/services/workspaces";

const features = [
  {
    icon: Zap,
    title: "Live by default",
    body: "Every move, edit and comment appears instantly for everyone on the board, across tabs and devices.",
  },
  {
    icon: GripVertical,
    title: "Drag, drop, done",
    body: "Reorder cards and columns with mouse, touch or keyboard. Concurrent moves never collide.",
  },
  {
    icon: Users,
    title: "Built for teams",
    body: "Workspaces with owner, member and viewer roles. Invite teammates with a single email link.",
  },
  {
    icon: ListFilter,
    title: "Focus on what matters",
    body: "Filter any board by assignee, label or due date and share the filtered view by URL.",
  },
  {
    icon: KeyRound,
    title: "Passwordless sign-in",
    body: "Magic links by email or Google sign-in. Nothing to remember, nothing to leak.",
  },
  {
    icon: ShieldCheck,
    title: "Full history",
    body: "A readable activity log on every card shows who changed what, and when.",
  },
];

const preview = [
  {
    name: "To do",
    cards: [
      { t: "Interview five pilot customers", l: ["blue"] },
      { t: "Draft pricing page copy", l: ["purple"] },
    ],
  },
  {
    name: "In progress",
    cards: [
      { t: "Realtime presence indicators", l: ["green", "blue"] },
      { t: "Fix flaky checkout test", l: ["red"] },
    ],
  },
  { name: "Done", cards: [{ t: "Ship onboarding checklist", l: ["green"] }] },
];

export default async function HomePage() {
  const user = await getCurrentUser();
  if (user) {
    const slug = await firstWorkspaceSlug(user.id);
    redirect(slug ? `/w/${slug}` : "/onboarding");
  }

  return (
    <div className="relative flex min-h-dvh flex-col">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[600px] bg-[radial-gradient(ellipse_at_top,color-mix(in_srgb,var(--primary)_14%,transparent),transparent_65%)]"
      />
      <header className="relative mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5">
        <Logo />
        <Link href="/sign-in" className={buttonClasses({ variant: "secondary", size: "sm" })}>
          Sign in
        </Link>
      </header>

      <main className="flex-1">
        <section className="relative overflow-hidden">
          <div className="relative mx-auto max-w-6xl px-5 pb-16 pt-14 text-center sm:pt-24">
            <p className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-muted-foreground shadow-xs">
              <span className="size-1.5 rounded-full bg-success" aria-hidden /> Real-time collaboration
            </p>
            <h1 className="mx-auto max-w-3xl text-4xl font-semibold tracking-tight text-balance sm:text-6xl">
              The calm, fast way to move work forward.
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-base text-muted-foreground text-pretty sm:text-lg">
              {PRODUCT_NAME} gives your team shared boards that stay in sync the moment anyone makes a change.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href="/sign-in" className={buttonClasses({ size: "lg" })}>
                Get started free <ArrowRight />
              </Link>
              <a href="#features" className={buttonClasses({ variant: "ghost", size: "lg" })}>
                See features
              </a>
            </div>

            <div
              className="mx-auto mt-16 max-w-4xl rounded-xl border border-border bg-surface p-2 shadow-overlay"
              aria-hidden
            >
              <div className="flex items-center gap-1.5 border-b border-border px-3 pb-2 pt-1">
                <span className="size-2.5 rounded-full bg-border-strong" />
                <span className="size-2.5 rounded-full bg-border-strong" />
                <span className="size-2.5 rounded-full bg-border-strong" />
                <span className="ml-3 text-xs font-medium text-muted-foreground">Product Launch</span>
              </div>
              <div className="grid grid-cols-1 gap-3 p-3 text-left sm:grid-cols-3">
                {preview.map((column) => (
                  <div key={column.name} className="rounded-lg bg-column p-2">
                    <p className="px-1.5 pb-2 pt-1 text-xs font-semibold text-muted-foreground">
                      {column.name}{" "}
                      <span className="ml-1 font-normal text-subtle-foreground">{column.cards.length}</span>
                    </p>
                    <div className="space-y-2">
                      {column.cards.map((card) => (
                        <div key={card.t} className="rounded-md bg-surface p-2.5 shadow-card">
                          <div className="mb-1.5 flex gap-1">
                            {card.l.map((color) => (
                              <span
                                key={color}
                                className="h-1.5 w-7 rounded-full"
                                style={{
                                  background: `var(--label-${color}-dot)`,
                                }}
                              />
                            ))}
                          </div>
                          <p className="text-[13px] font-medium">{card.t}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section id="features" className="mx-auto max-w-6xl px-5 py-20">
          <h2 className="text-center text-2xl font-semibold tracking-tight sm:text-3xl">
            Everything a team board needs
          </h2>
          <div className="mt-12 grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => (
              <div key={feature.title} className="bg-surface p-6">
                <feature.icon className="size-5 text-primary" aria-hidden />
                <h3 className="mt-4 text-sm font-semibold">{feature.title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{feature.body}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-border py-8 text-center text-xs text-subtle-foreground">
        © {new Date().getFullYear()} {PRODUCT_NAME}. All rights reserved.
      </footer>
    </div>
  );
}
