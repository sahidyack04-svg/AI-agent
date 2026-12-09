"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { signUp } from "@/lib/authClient";
import { authErrorMessage } from "@/lib/authErrorMessage";

const MIN_PASSWORD_LENGTH = 8;

export default function SignUpPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    setSubmitting(true);
    setError(null);
    // The real preferred name is collected afterward by the app's own
    // onboarding flow (display name is explicitly not an auth credential) —
    // this is just a Better Auth-required placeholder derived from the email.
    const placeholderName = email.trim().split("@")[0] || "New user";
    const { error: signUpError } = await signUp.email({ name: placeholderName, email: email.trim(), password });
    setSubmitting(false);
    if (signUpError) {
      // The raw message is sometimes a validation-library string and
      // sometimes nothing at all (an unhandled server error has no code or
      // message) — authErrorMessage always returns accurate, safe text
      // instead of guessing or showing internals.
      console.error("[sign-up] failed:", signUpError);
      setError(authErrorMessage(signUpError, "sign-up"));
      return;
    }
    // A fresh account always starts unonboarded — the app's own onboarding
    // flow (name/interests) collects the rest after this redirect.
    router.push("/");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen flex-1 items-center justify-center p-4">
      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4 rounded-2xl border border-card-border bg-card p-6">
        <div className="text-center">
          <h1 className="font-[family-name:var(--font-fraunces)] text-xl font-semibold italic text-foreground">AIRA</h1>
          <p className="mt-1 text-sm text-muted">Create your own personal account</p>
        </div>

        <div className="space-y-3">
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-lg border border-card-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accent-sage"
          />
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={`Password (min. ${MIN_PASSWORD_LENGTH} characters)`}
            className="w-full rounded-lg border border-card-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accent-sage"
          />
        </div>

        {error && <p className="text-xs text-red-500">{error}</p>}

        <button
          type="submit"
          disabled={submitting || !email.trim() || password.length < MIN_PASSWORD_LENGTH}
          className="w-full rounded-lg bg-gradient-to-br from-accent-sage to-accent-lavender px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {submitting ? "Creating account…" : "Create account"}
        </button>

        <p className="text-center text-xs text-muted">
          Already have an account?{" "}
          <Link href="/sign-in" className="font-medium text-foreground underline">
            Sign in
          </Link>
        </p>
      </form>
    </div>
  );
}
