"use server";

import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { z } from "zod";
import { signIn } from "@/server/auth";

export type SignInState = { error?: string; email?: string };

/** Only same-origin relative paths are allowed as post-login destinations. */
function safeCallback(value: FormDataEntryValue | null): string {
  const path = typeof value === "string" ? value : "";
  return path.startsWith("/") && !path.startsWith("//") ? path : "/";
}

export async function signInWithEmail(_state: SignInState, formData: FormData): Promise<SignInState> {
  const parsed = z.string().trim().toLowerCase().email().safeParse(formData.get("email"));
  if (!parsed.success) return { error: "Enter a valid email address.", email: String(formData.get("email") ?? "") };
  try {
    await signIn("nodemailer", {
      email: parsed.data,
      redirectTo: safeCallback(formData.get("callbackUrl")),
      redirect: false,
    });
  } catch (error) {
    if (error instanceof AuthError)
      return { error: "We couldn't send a sign-in link. Please try again.", email: parsed.data };
    throw error;
  }
  redirect("/sign-in/check-email");
}

export async function signInWithGoogle(formData: FormData) {
  await signIn("google", {
    redirectTo: safeCallback(formData.get("callbackUrl")),
  });
}
