import { DrizzleAdapter } from "@auth/drizzle-adapter";
import NextAuth, { type NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";
import Nodemailer from "next-auth/providers/nodemailer";
import { db } from "./db";
import { accounts, sessions, users, verificationTokens } from "./db/schema";
import { googleAuthEnabled } from "./env";
import { actionEmail, sendMail } from "./mail";

const providers: NextAuthConfig["providers"] = [
  Nodemailer({
    // Delivery goes through our own mailer (which can log to the console), so
    // the provider's own transport is never used.
    server: process.env.EMAIL_SERVER || "smtp://localhost:25",
    from: process.env.EMAIL_FROM,
    maxAge: 60 * 60,
    async sendVerificationRequest({ identifier, url }) {
      await sendMail({
        to: identifier,
        subject: "Your sign-in link",
        ...actionEmail({
          heading: "Sign in to Kanban",
          body: "Click the button below to sign in. The link expires in one hour and can be used once.",
          cta: "Sign in",
          url,
        }),
      });
    },
  }),
];

if (googleAuthEnabled()) {
  // Google verifies email ownership, so linking to an existing email account is safe.
  providers.push(Google({ allowDangerousEmailAccountLinking: true }));
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: DrizzleAdapter(db, {
    usersTable: users,
    accountsTable: accounts,
    sessionsTable: sessions,
    verificationTokensTable: verificationTokens,
  }),
  // Database sessions can be revoked instantly (sign out everywhere, removed users).
  session: { strategy: "database", maxAge: 30 * 24 * 60 * 60 },
  providers,
  pages: {
    signIn: "/sign-in",
    verifyRequest: "/sign-in/check-email",
    error: "/sign-in",
  },
  trustHost: true,
  callbacks: {
    session({ session, user }) {
      session.user.id = user.id;
      return session;
    },
  },
});
