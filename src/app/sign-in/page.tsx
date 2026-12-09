"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { signIn } from "@/lib/authClient";
import { authErrorMessage } from "@/lib/authErrorMessage";

function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    const { error: signInError } = await signIn.email({ email: email.trim(), password });
    setSubmitting(false);
    if (signInError) {
      console.error("[sign-in] failed:", signInError);
      setError(authErrorMessage(signInError, "sign-in"));
      return;
    }
    router.push(searchParams.get("from") || "/");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4 rounded-2xl border border-card-border bg-card p-6">
      <div className="text-center">
        <h1 className="font-[family-name:var(--font-fraunces)] text-xl font-semibold italic text-foreground">AIRA</h1>
        <p className="mt-1 text-sm text-muted">Sign in to your personal account</p>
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
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          className="w-full rounded-lg border border-card-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accent-sage"
        />
      </div>

      {error && <p className="text-xs text-red-500">{error}</p>}

      <button
        type="submit"
        disabled={submitting || !email.trim() || !password}
        className="w-full rounded-lg bg-gradient-to-br from-accent-sage to-accent-lavender px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {submitting ? "Signing in…" : "Sign in"}
      </button>

      <p className="text-center text-xs text-muted">
        New here?{" "}
        <Link href="/sign-up" className="font-medium text-foreground underline">
          Create an account
        </Link>
      </p>
    </form>
  );
}

export default function SignInPage() {
  return (
    <div className="flex min-h-screen flex-1 items-center justify-center p-4">
      <Suspense fallback={null}>
        <SignInForm />
      </Suspense>
    </div>
  );
}
