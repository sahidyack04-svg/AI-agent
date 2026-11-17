"use client";

import { useState } from "react";

export default function OnboardingGate({
  onComplete,
}: {
  onComplete: (result: { userName: string; conversationId: number; greeting: string }) => void;
}) {
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userName: name.trim() }),
      });
      if (!res.ok) throw new Error("Couldn't save your name. Try again.");
      const data = await res.json();
      onComplete({ userName: name.trim(), conversationId: data.conversationId, greeting: data.message.content });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-[70vh] flex-1 items-center justify-center">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl border border-card-border bg-card p-6 text-center">
        <h1 className="text-lg font-semibold">Hi! Before we get started,</h1>
        <p className="text-sm text-muted">what should I call you?</p>
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your name"
          className="w-full rounded-lg border border-card-border bg-background px-3 py-2 text-center text-sm outline-none focus:ring-2 focus:ring-accent-blue"
        />
        {error && <p className="text-xs text-red-500">{error}</p>}
        <button
          type="submit"
          disabled={!name.trim() || submitting}
          className="w-full rounded-lg bg-gradient-to-br from-accent-blue to-accent-violet px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {submitting ? "Saving…" : "Continue"}
        </button>
      </form>
    </div>
  );
}
