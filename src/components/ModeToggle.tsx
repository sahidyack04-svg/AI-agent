"use client";

export type Mode = "voice" | "chat";

export default function ModeToggle({ mode, onChange }: { mode: Mode; onChange: (m: Mode) => void }) {
  return (
    <div className="inline-flex rounded-full border border-card-border bg-card p-1 text-sm">
      {(["voice", "chat"] as const).map((m) => (
        <button
          key={m}
          onClick={() => onChange(m)}
          className={`rounded-full px-4 py-1.5 capitalize transition-colors ${
            mode === m
              ? "bg-gradient-to-br from-accent-blue to-accent-violet text-white"
              : "text-muted hover:text-foreground"
          }`}
        >
          {m} Mode
        </button>
      ))}
    </div>
  );
}
