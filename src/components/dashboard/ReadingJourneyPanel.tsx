"use client";

import { useEffect, useState } from "react";
import { useSettings } from "@/hooks/useSettings";
import DashboardCard from "./DashboardCard";
import CelebrationOverlay from "./CelebrationOverlay";

type Book = {
  id: number;
  title: string;
  author: string | null;
  status: "reading" | "completed" | "paused";
  totalPages: number | null;
  currentPage: number;
  dailyTargetMinutes: number | null;
};
type ReadingSession = { id: number; date: string; minutes: number; pagesRead: number | null; book: { title: string } };

export default function ReadingJourneyPanel() {
  const { settings } = useSettings();
  const [books, setBooks] = useState<Book[]>([]);
  const [streak, setStreak] = useState(0);
  const [sessions, setSessions] = useState<ReadingSession[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [newBook, setNewBook] = useState({ title: "", author: "", totalPages: "", dailyTargetMinutes: "" });
  const [logFor, setLogFor] = useState<number | null>(null);
  const [logMinutes, setLogMinutes] = useState("");
  const [logPages, setLogPages] = useState("");
  const [celebrate, setCelebrate] = useState<string | null>(null);

  function refresh() {
    fetch("/api/books").then((r) => r.json()).then(setBooks).catch(() => {});
    fetch("/api/reading/streak").then((r) => r.json()).then((d) => setStreak(d.streak ?? 0)).catch(() => {});
    fetch("/api/reading-sessions").then((r) => r.json()).then(setSessions).catch(() => {});
  }
  useEffect(refresh, []);

  async function addBook() {
    if (!newBook.title.trim()) return;
    await fetch("/api/books", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newBook.title.trim(),
        author: newBook.author.trim() || undefined,
        totalPages: newBook.totalPages ? Number(newBook.totalPages) : undefined,
        dailyTargetMinutes: newBook.dailyTargetMinutes ? Number(newBook.dailyTargetMinutes) : undefined,
      }),
    });
    setNewBook({ title: "", author: "", totalPages: "", dailyTargetMinutes: "" });
    setShowAdd(false);
    refresh();
  }

  async function logSession(bookId: number) {
    const minutes = Number(logMinutes) || 0;
    const pagesRead = Number(logPages) || 0;
    if (minutes <= 0 && pagesRead <= 0) return;
    await fetch("/api/reading-sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bookId, minutes, pagesRead }),
    });
    setLogFor(null);
    setLogMinutes("");
    setLogPages("");
    refresh();
  }

  async function markCompleted(book: Book) {
    const res = await fetch("/api/books", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: book.id, status: "completed" }),
    });
    const data = await res.json();
    if (data.justCompleted && settings.celebrationsEnabled) setCelebrate(book.title);
    refresh();
  }

  async function togglePause(book: Book) {
    await fetch("/api/books", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: book.id, status: book.status === "paused" ? "reading" : "paused" }),
    });
    refresh();
  }

  const active = books.filter((b) => b.status !== "completed");
  const completed = books.filter((b) => b.status === "completed");

  return (
    <DashboardCard
      title="Reading Journey"
      action={
        streak > 0 ? (
          <span className="rounded-full bg-pale-gold/70 px-2.5 py-0.5 text-xs font-medium text-muted-gold">
            🔥 {streak}-day streak
          </span>
        ) : undefined
      }
    >
      {celebrate && <CelebrationOverlay title={celebrate} onClose={() => setCelebrate(null)} />}

      {active.length === 0 ? (
        <p className="text-sm text-text-secondary">No books in progress — add one to start tracking your reading.</p>
      ) : (
        <div className="space-y-3">
          {active.map((b) => {
            const pct = b.totalPages ? Math.min(100, Math.round((b.currentPage / b.totalPages) * 100)) : null;
            return (
              <div key={b.id} className="rounded-[10px] border border-card-border bg-background px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{b.title}</p>
                    <p className="truncate text-xs text-text-muted">
                      {b.author ?? "Unknown author"}
                      {b.status === "paused" ? " · paused" : ""}
                      {b.dailyTargetMinutes ? ` · goal ${b.dailyTargetMinutes} min/day` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1.5 text-xs">
                    <button onClick={() => setLogFor(logFor === b.id ? null : b.id)} className="rounded-full border border-card-border px-2.5 py-1 hover:text-foreground">
                      Log
                    </button>
                    <button onClick={() => togglePause(b)} className="rounded-full border border-card-border px-2.5 py-1 hover:text-foreground">
                      {b.status === "paused" ? "Resume" : "Pause"}
                    </button>
                    <button onClick={() => markCompleted(b)} className="rounded-full border border-card-border px-2.5 py-1 hover:text-foreground">
                      Complete
                    </button>
                  </div>
                </div>

                {pct !== null && (
                  <div className="mt-2 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-light-sage">
                      <div className="h-full rounded-full bg-accent-lavender" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="shrink-0 text-[11px] text-text-muted">{b.currentPage}/{b.totalPages}</span>
                  </div>
                )}

                {logFor === b.id && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <input
                      value={logMinutes}
                      onChange={(e) => setLogMinutes(e.target.value)}
                      placeholder="Minutes"
                      inputMode="numeric"
                      className="w-20 rounded-md border border-card-border bg-card px-2 py-1 text-xs"
                    />
                    <input
                      value={logPages}
                      onChange={(e) => setLogPages(e.target.value)}
                      placeholder="Pages read"
                      inputMode="numeric"
                      className="w-24 rounded-md border border-card-border bg-card px-2 py-1 text-xs"
                    />
                    <button onClick={() => logSession(b.id)} className="rounded-full bg-dark-sage px-3 py-1 text-xs font-medium text-white">
                      Save
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {sessions.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-xs text-text-muted">Recent reading activity</summary>
          <ul className="mt-1.5 space-y-1">
            {sessions.slice(0, 4).map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2 rounded-[8px] bg-background px-2.5 py-1.5 text-xs text-text-muted">
                <span className="truncate">{s.book.title}</span>
                <span className="shrink-0">
                  {s.minutes > 0 ? `${s.minutes} min` : ""}
                  {s.minutes > 0 && s.pagesRead ? " · " : ""}
                  {s.pagesRead ? `${s.pagesRead} pages` : ""}
                  {" · "}
                  {new Date(s.date).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {completed.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-xs text-text-muted">{completed.length} completed book{completed.length === 1 ? "" : "s"}</summary>
          <ul className="mt-1.5 space-y-1">
            {completed.map((b) => (
              <li key={b.id} className="truncate rounded-[8px] bg-background px-2.5 py-1.5 text-xs text-text-muted">
                {b.title} {b.author ? `— ${b.author}` : ""}
              </li>
            ))}
          </ul>
        </details>
      )}

      {!showAdd ? (
        <button onClick={() => setShowAdd(true)} className="mt-3 rounded-full border border-card-border px-3 py-1.5 text-xs font-medium text-text-body hover:text-foreground">
          + Add a book
        </button>
      ) : (
        <div className="mt-3 space-y-2 rounded-[10px] border border-card-border bg-background p-3">
          <input
            value={newBook.title}
            onChange={(e) => setNewBook((n) => ({ ...n, title: e.target.value }))}
            placeholder="Title"
            className="w-full rounded-md border border-card-border bg-card px-2 py-1.5 text-sm"
          />
          <div className="flex gap-2">
            <input
              value={newBook.author}
              onChange={(e) => setNewBook((n) => ({ ...n, author: e.target.value }))}
              placeholder="Author (optional)"
              className="flex-1 rounded-md border border-card-border bg-card px-2 py-1.5 text-xs"
            />
            <input
              value={newBook.totalPages}
              onChange={(e) => setNewBook((n) => ({ ...n, totalPages: e.target.value }))}
              placeholder="Total pages"
              inputMode="numeric"
              className="w-24 rounded-md border border-card-border bg-card px-2 py-1.5 text-xs"
            />
            <input
              value={newBook.dailyTargetMinutes}
              onChange={(e) => setNewBook((n) => ({ ...n, dailyTargetMinutes: e.target.value }))}
              placeholder="Goal min/day"
              inputMode="numeric"
              className="w-24 rounded-md border border-card-border bg-card px-2 py-1.5 text-xs"
            />
          </div>
          <div className="flex gap-2">
            <button onClick={addBook} disabled={!newBook.title.trim()} className="rounded-full bg-dark-sage px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50">
              Add book
            </button>
            <button onClick={() => setShowAdd(false)} className="rounded-full border border-card-border px-3 py-1.5 text-xs text-text-secondary hover:text-foreground">
              Cancel
            </button>
          </div>
        </div>
      )}
    </DashboardCard>
  );
}
