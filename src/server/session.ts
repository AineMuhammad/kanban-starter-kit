import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "./auth";
import { unauthenticated } from "./errors";

export type CurrentUser = {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
};

/** The signed-in user, memoised per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth();
  const user = session?.user;
  if (!user?.id || !user.email) return null;
  return {
    id: user.id,
    name: user.name ?? null,
    email: user.email,
    image: user.image ?? null,
  };
});

/** For pages: sends anonymous visitors to sign in, then back here. */
export async function requireUser(callbackUrl?: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(callbackUrl ? `/sign-in?callbackUrl=${encodeURIComponent(callbackUrl)}` : "/sign-in");
  return user;
}

/** For actions and route handlers: throws instead of redirecting. */
export async function requireUserId(): Promise<string> {
  const user = await getCurrentUser();
  if (!user) throw unauthenticated();
  return user.id;
}
