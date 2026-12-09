"use client";

import { useRef, useState } from "react";
import { INTEREST_CATALOG } from "@/lib/discoverySources";

export default function OnboardingGate({
  onComplete,
}: {
  onComplete: (result: { userName: string; conversationId: number; greeting: string }) => void;
}) {
  const [step, setStep] = useState<"name" | "interests">("name");
  const [name, setName] = useState("");
  const [interests, setInterests] = useState<Set<string>>(new Set());
  const [customInterest, setCustomInterest] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingResult, setPendingResult] = useState<{
    userName: string;
    conversationId: number;
    greeting: string;
  } | null>(null);
  // State-based `submitting` alone can't stop a rapid double-click/double-submit:
  // two click events can both read the pre-update `submitting === false` closure
  // before React re-renders the disabled button. This ref is set synchronously,
  // so the second call sees it immediately regardless of render timing.
  const submittingRef = useRef(false);

  async function submitName(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || submittingRef.current) return;
    if (trimmed.length > 60) {
      setError("Name must be 60 characters or fewer.");
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userName: trimmed }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "Couldn't save your name. Try again.");
      setPendingResult({ userName: trimmed, conversationId: data.conversationId, greeting: data.message.content });
      setStep("interests");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  function toggleInterest(label: string) {
    setInterests((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  }

  function addCustom() {
    if (!customInterest.trim()) return;
    toggleInterest(customInterest.trim());
    setCustomInterest("");
  }

  // Onboarding ends here — straight to the dashboard. Education level, "what
  // do you want help with," and every other preference is collected later,
  // on demand, through Settings (About you / Personalisation) rather than
  // forcing a new account through more screens before they see AIRA at all.
  async function finishInterests() {
    setSubmitting(true);
    try {
      await Promise.all(
        [...interests].map((label) =>
          fetch("/api/interests", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ label }),
          }),
        ),
      );
    } finally {
      setSubmitting(false);
      if (pendingResult) onComplete(pendingResult);
    }
  }

  if (step === "name") {
    return (
      <div className="flex min-h-[70vh] flex-1 items-center justify-center">
        <form onSubmit={submitName} className="w-full max-w-sm space-y-4 rounded-2xl border border-card-border bg-card p-6 text-center">
          <h1 className="text-lg font-semibold">Hi! Before we get started,</h1>
          <p className="text-sm text-muted">what should I call you?</p>
          <input
            autoFocus
            autoComplete="off"
            name="aira-onboarding-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            maxLength={60}
            className="w-full rounded-lg border border-card-border bg-background px-3 py-2 text-center text-sm outline-none focus:ring-2 focus:ring-accent-sage"
          />
          {error && <p className="text-xs text-red-500">{error}</p>}
          <button
            type="submit"
            disabled={!name.trim() || submitting}
            className="w-full rounded-lg bg-gradient-to-br from-accent-sage to-accent-lavender px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {submitting ? "Saving…" : "Continue"}
          </button>
        </form>
      </div>
    );
  }

  if (step === "interests") return (
    <div className="flex min-h-[70vh] flex-1 items-center justify-center">
      <div className="w-full max-w-lg space-y-4 rounded-2xl border border-card-border bg-card p-6">
        <div className="text-center">
          <h1 className="text-lg font-semibold">What are you interested in?</h1>
          <p className="mt-1 text-sm text-muted">
            I&apos;ll find useful updates and discoveries based on what you love. You can change this anytime in Settings.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {INTEREST_CATALOG.map((label) => (
            <button
              key={label}
              type="button"
              onClick={() => toggleInterest(label)}
              className={`rounded-lg border px-2 py-1.5 text-left text-xs transition-colors ${
                interests.has(label)
                  ? "border-accent-sage bg-gradient-to-br from-accent-sage to-accent-lavender text-white"
                  : "border-card-border text-muted hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <input
            value={customInterest}
            onChange={(e) => setCustomInterest(e.target.value)}
            placeholder="Other interest…"
            className="flex-1 rounded-lg border border-card-border bg-background px-2 py-1.5 text-sm"
          />
          <button type="button" onClick={addCustom} className="rounded-lg border border-card-border px-3 py-1.5 text-sm">
            Add
          </button>
        </div>

        {[...interests].filter((i) => !(INTEREST_CATALOG as readonly string[]).includes(i)).length > 0 && (
          <div className="flex flex-wrap gap-1">
            {[...interests]
              .filter((i) => !(INTEREST_CATALOG as readonly string[]).includes(i))
              .map((i) => (
                <span key={i} className="rounded-full bg-background px-2 py-0.5 text-xs">
                  {i} <button onClick={() => toggleInterest(i)}>×</button>
                </span>
              ))}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button
            onClick={() => pendingResult && onComplete(pendingResult)}
            className="rounded-lg border border-card-border px-3 py-1.5 text-sm"
          >
            Skip
          </button>
          <button
            onClick={finishInterests}
            disabled={submitting}
            className="rounded-lg bg-gradient-to-br from-accent-sage to-accent-lavender px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50"
          >
            {submitting ? "Saving…" : "Finish"}
          </button>
        </div>
      </div>
    </div>
  );
}
