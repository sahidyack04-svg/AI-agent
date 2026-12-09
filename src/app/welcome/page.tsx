"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signUp } from "@/lib/authClient";
import { authErrorMessage } from "@/lib/authErrorMessage";

const MAX_NAME_LENGTH = 60;

// A cryptographically secure, unique, throwaway credential pair — the
// person's real auth identity on the User/Account rows. Generated here (Web
// Crypto, not Math.random) and never shown to or chosen by the person, never
// derived from their name, and never reused anywhere else. The session this
// produces goes through the exact same signUp.email() path as a registered
// account, so it gets the same HttpOnly/Secure/SameSite cookie and the same
// server-side session row — nothing new to trust, just Better Auth's
// existing, already-hardened machinery with a generated identity instead of
// a human-chosen one. Name-only access identifies THIS BROWSER, not a
// verified real-world identity — see the Settings disclosure for that.
function generateProfileCredentials(): { email: string; password: string } {
  const id = crypto.randomUUID();
  const passwordBytes = crypto.getRandomValues(new Uint8Array(32));
  const password = Array.from(passwordBytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return { email: `guest-${id}@guest.aira.local`, password };
}

// Normalises collapsible whitespace only — never rewrites or guesses at the
// name itself.
function normaliseName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

export default function WelcomePage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [welcomedName, setWelcomedName] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    const trimmed = normaliseName(name);
    if (!trimmed) return;
    if (trimmed.length > MAX_NAME_LENGTH) {
      setError(`Name must be ${MAX_NAME_LENGTH} characters or fewer.`);
      return;
    }

    setSubmitting(true);
    setError(null);

    const { email, password } = generateProfileCredentials();
    const { error: signUpError } = await signUp.email({ name: trimmed, email, password });
    if (signUpError) {
      console.error("[welcome] profile creation failed:", signUpError);
      setError(authErrorMessage(signUpError, "sign-up"));
      setSubmitting(false);
      return;
    }

    // Persists the display name onto this user's own Settings row (separate
    // from the throwaway auth email above) and creates their welcome
    // conversation. A failure here is reported, not hidden — redirecting to
    // the dashboard without a real profile would contradict "do not create
    // or retrieve a profile silently."
    const onboardRes = await fetch("/api/onboarding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userName: trimmed, isGuest: true }),
    }).catch(() => null);

    if (!onboardRes || !onboardRes.ok) {
      setError("Your session was created, but saving your profile failed. Please try again.");
      setSubmitting(false);
      return;
    }

    setWelcomedName(trimmed);
    setTimeout(() => {
      router.push("/");
      router.refresh();
    }, 900);
  }

  if (welcomedName) {
    return (
      <div className="flex min-h-screen flex-1 items-center justify-center p-4">
        <p className="font-[family-name:var(--font-fraunces)] text-xl italic text-foreground">Welcome to AIRA, {welcomedName}!</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-1 items-center justify-center p-4">
      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4 rounded-2xl border border-card-border bg-card p-6 text-center">
        <h1 className="font-[family-name:var(--font-fraunces)] text-2xl font-semibold italic text-foreground">Welcome to AIRA</h1>

        <div className="space-y-2 text-left">
          <label htmlFor="aira-welcome-name" className="text-sm text-muted">
            What&apos;s your name?
          </label>
          <input
            id="aira-welcome-name"
            autoFocus
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={MAX_NAME_LENGTH}
            className="w-full rounded-lg border border-card-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accent-sage"
          />
        </div>

        {error && <p className="text-xs text-red-500">{error}</p>}

        <button
          type="submit"
          disabled={!name.trim() || submitting}
          className="w-full rounded-lg bg-gradient-to-br from-accent-sage to-accent-lavender px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {submitting ? "Setting up your dashboard…" : "Continue"}
        </button>
      </form>
    </div>
  );
}
