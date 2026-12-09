"use client";

import { useEffect, useState } from "react";
import ThemeToggle from "@/components/ThemeToggle";
import { relativeDayTimeLabel } from "@/lib/relativeDay";

type Reminder = { id: number; text: string; dueAt: string; done: boolean };

function initials(name: string | null): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function BellIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M6 8a6 6 0 1 1 12 0c0 3 1 5 1.5 6H4.5C5 13 6 11 6 8Z" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M9.5 18a2.5 2.5 0 0 0 5 0" strokeLinecap="round" />
    </svg>
  );
}

/**
 * One consistent header for every section (including the dashboard) — title +
 * optional subtitle on the left, notifications/theme/profile on the right.
 * Replaces the old per-section Greeting+<h2> block and the dashboard's own
 * ad-hoc header so every page shares the same alignment.
 */
export default function TopBar({
  title,
  subtitle,
  userName,
  onOpenSettings,
}: {
  title: string;
  subtitle?: string | null;
  userName: string | null;
  onOpenSettings: () => void;
}) {
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);

  useEffect(() => {
    fetch("/api/reminders")
      .then((r) => r.json())
      .then(setReminders)
      .catch(() => {});
  }, []);

  const pending = reminders.filter((r) => !r.done);

  return (
    <header className="flex items-center justify-between gap-4 rounded-2xl border border-card-border bg-card px-5 py-4">
      <div className="min-w-0">
        <h1 className="truncate font-serif text-xl italic tracking-tight text-foreground sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-0.5 truncate text-sm text-text-secondary">{subtitle}</p>}
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        <ThemeToggle />

        <div className="relative">
          <button
            onClick={() => setShowNotifications((s) => !s)}
            className="relative flex h-10 w-10 items-center justify-center rounded-full border border-card-border bg-background text-text-secondary transition-colors hover:text-foreground"
            aria-label="Notifications"
          >
            <BellIcon />
            {pending.length > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-muted-gold text-[10px] font-medium text-foreground">
                {pending.length > 9 ? "9+" : pending.length}
              </span>
            )}
          </button>
          {showNotifications && (
            <div className="absolute right-0 top-12 z-20 w-64 rounded-[10px] border border-card-border bg-card p-3 shadow-lg">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-secondary">Reminders</p>
              {pending.length === 0 ? (
                <p className="text-xs text-text-muted">Nothing pending.</p>
              ) : (
                <ul className="space-y-1.5">
                  {pending
                    .slice()
                    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime())
                    .slice(0, 6)
                    .map((r) => (
                      <li key={r.id} className="text-xs text-text-body">
                        {r.text}
                        <span className="block text-text-muted">{relativeDayTimeLabel(new Date(r.dueAt))}</span>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <button
          onClick={onOpenSettings}
          title="Settings"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-accent-sage to-accent-lavender text-sm font-semibold text-white transition-opacity hover:opacity-90"
        >
          {initials(userName)}
        </button>
      </div>
    </header>
  );
}
