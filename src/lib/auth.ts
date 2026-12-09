import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { prisma } from "@/lib/db";

// Vercel serves this project at more than one valid hostname: the stable
// alias (BETTER_AUTH_URL, below) and a unique per-deployment URL that
// changes on every `vercel --prod` (e.g. https://aira-<hash>-<team>.vercel.app).
// Without this, a real visitor who opens the per-deployment URL instead of
// the alias gets every auth request rejected with "Invalid origin" — this
// is the exact root cause of the "Couldn't create your account" error
// users saw, since BETTER_AUTH_URL alone only trusts the one pinned origin.
const TRUSTED_ORIGINS = ["https://aira-app-red.vercel.app", "https://*-sahidyas-projects-9055bcac.vercel.app"];

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  trustedOrigins: TRUSTED_ORIGINS,
  emailAndPassword: {
    enabled: true,
    // Explicit, not relying on Better Auth's implicit defaults — enforced
    // server-side on signup AND on change-password, so a client that skips
    // its own validation (or a direct API call) can't bypass this.
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    // cookieCache intentionally disabled: when enabled, getSession() can
    // authenticate straight from a signed cookie blob without checking the
    // database, so a stolen session_token+session_data cookie pair stays
    // valid for up to maxAge AFTER sign-out (the legitimate browser clears
    // both cookies on sign-out, but a replayed/stolen copy of them would
    // not be). Every session check now always hits the database, so sign-out
    // and session revocation take effect immediately for every request.
    cookieCache: { enabled: false },
  },
  plugins: [nextCookies()],
});
