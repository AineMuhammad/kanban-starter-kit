import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { googleAuthEnabled } from "@/server/env";
import { getCurrentUser } from "@/server/session";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

const errorMessages: Record<string, string> = {
  Verification: "That sign-in link has expired or was already used. Request a new one below.",
  OAuthAccountNotLinked: "This email is already linked to another sign-in method. Use that method instead.",
  AccessDenied: "Access was denied. Please try again.",
};

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const params = await searchParams;
  const callbackUrl = typeof params.callbackUrl === "string" ? params.callbackUrl : "/";
  if (await getCurrentUser()) redirect(callbackUrl.startsWith("/") ? callbackUrl : "/");

  const error =
    typeof params.error === "string"
      ? (errorMessages[params.error] ?? "Something went wrong signing you in. Please try again.")
      : null;
  return (
    <div className="rounded-xl border border-border bg-surface p-6 shadow-card sm:p-8">
      <div className="mb-6 space-y-1.5">
        <h1 className="text-xl font-semibold tracking-tight">Welcome</h1>
        <p className="text-sm text-muted-foreground">Sign in or create an account. No password needed.</p>
      </div>
      {error ? (
        <div
          role="alert"
          className="mb-5 rounded-md border border-danger/25 bg-danger-soft px-3 py-2.5 text-[13px] text-danger-soft-foreground"
        >
          {error}
        </div>
      ) : null}
      <SignInForm callbackUrl={callbackUrl} googleEnabled={googleAuthEnabled()} />
      <p className="mt-6 text-center text-xs leading-relaxed text-subtle-foreground">
        By continuing you agree to the Terms of Service and Privacy Policy.
      </p>
    </div>
  );
}
