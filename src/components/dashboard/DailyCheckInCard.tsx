"use client";

import { useRef, useState } from "react";
import { useSettings } from "@/hooks/useSettings";
import type { DailyTask } from "@/hooks/useDailyTasks";
import { addDays, localDateKey, startOfLocalDay } from "@/lib/dateKey";
import { greetingWord } from "@/lib/greeting";
import DashboardCard from "./DashboardCard";

// Purely decorative, symmetric and NOT animated — the evening check-in is a
// text exchange, not a live audio session, so this must never imply sound is
// actually playing (unlike AiraOrb's speaking state, which IS driven by real
// tts.speaking and does animate).
function StaticWaveform() {
  const heights = [6, 11, 16, 10, 20, 13, 22, 14, 9, 17, 12, 7];
  return (
    <div className="mb-3 flex h-8 items-center justify-center gap-1" aria-hidden>
      {heights.map((h, i) => (
        <span
          key={i}
          className="w-1 rounded-full"
          style={{ height: h, background: "linear-gradient(180deg, var(--accent-champagne), var(--accent-lavender))", opacity: 0.75 }}
        />
      ))}
    </div>
  );
}

type ProposedTask = {
  title: string;
  category: "study" | "assignment" | "reading" | "personal" | "other";
  priority: "high" | "medium" | "low";
  estimatedMinutes?: number;
  dueTime?: string;
};

type CheckinRow = { id: number; title: string };
type CheckinProposal = { confirmed: CheckinRow[]; uncertain: CheckinRow[]; notMentioned: CheckinRow[]; summary: string };

const CATEGORIES = ["study", "assignment", "reading", "personal", "other"] as const;
const PRIORITIES = ["high", "medium", "low"] as const;

function nowHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export default function DailyCheckInCard({ tasks, refreshTasks }: { tasks: DailyTask[]; refreshTasks: () => void }) {
  const { settings, update } = useSettings();
  const todayKey = localDateKey();
  // Synchronous guard against a fast double-click/double-Enter saving the
  // same plan or check-in twice before React re-renders a disabled button.
  const submittingRef = useRef(false);

  const [morningText, setMorningText] = useState("");
  const [morningProposal, setMorningProposal] = useState<ProposedTask[] | null>(null);
  const [morningSource, setMorningSource] = useState<"ai" | "manual" | null>(null);
  const [morningBusy, setMorningBusy] = useState(false);
  const [morningError, setMorningError] = useState<string | null>(null);

  const [eveningText, setEveningText] = useState("");
  const [eveningProposal, setEveningProposal] = useState<CheckinProposal | null>(null);
  const [eveningConfirmedChecked, setEveningConfirmedChecked] = useState<Set<number>>(new Set());
  const [eveningUncertainChecked, setEveningUncertainChecked] = useState<Set<number>>(new Set());
  const [carryForward, setCarryForward] = useState(true);
  const [carryForwardDate, setCarryForwardDate] = useState(() => localDateKey(addDays(startOfLocalDay(), 1)));
  const [eveningBusy, setEveningBusy] = useState(false);
  const [eveningError, setEveningError] = useState<string | null>(null);

  const showMorning = tasks.length === 0 && settings.planningSkippedDate !== todayKey;
  const showEvening =
    !showMorning &&
    settings.eveningCheckInEnabled &&
    nowHHMM() >= settings.eveningCheckInTime &&
    tasks.length > 0 &&
    settings.eveningCheckInDoneDate !== todayKey &&
    settings.eveningCheckInSkippedDate !== todayKey;

  if (!showMorning && !showEvening) return null;

  async function submitMorningText() {
    if (!morningText.trim()) return;
    setMorningBusy(true);
    setMorningError(null);
    try {
      const res = await fetch("/api/daily-tasks/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: morningText }),
      });
      const data = await res.json();
      if (!res.ok || !data.tasks?.length) {
        setMorningError("Couldn't find any tasks in that — try listing them one per line.");
        return;
      }
      setMorningProposal(data.tasks);
      setMorningSource(data.source);
    } catch {
      setMorningError("Something went wrong reaching AIRA. You can try again.");
    } finally {
      setMorningBusy(false);
    }
  }

  async function confirmMorningPlan() {
    if (!morningProposal?.length || submittingRef.current) return;
    submittingRef.current = true;
    setMorningBusy(true);
    try {
      await fetch("/api/daily-tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tasks: morningProposal }),
      });
      setMorningText("");
      setMorningProposal(null);
      setMorningSource(null);
      refreshTasks();
    } catch {
      setMorningError("Couldn't save your plan — try again.");
    } finally {
      setMorningBusy(false);
      submittingRef.current = false;
    }
  }

  function skipMorning() {
    update({ planningSkippedDate: todayKey });
  }

  function updateProposalRow(i: number, patch: Partial<ProposedTask>) {
    setMorningProposal((rows) => (rows ? rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)) : rows));
  }

  function removeProposalRow(i: number) {
    setMorningProposal((rows) => (rows ? rows.filter((_, idx) => idx !== i) : rows));
  }

  async function submitEveningText() {
    if (!eveningText.trim()) return;
    setEveningBusy(true);
    setEveningError(null);
    try {
      const res = await fetch("/api/daily-tasks/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: eveningText }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEveningError(data.error ?? "Something went wrong comparing your day.");
        return;
      }
      setEveningProposal(data);
      setEveningConfirmedChecked(new Set(data.confirmed.map((r: CheckinRow) => r.id)));
      setEveningUncertainChecked(new Set());
    } catch {
      setEveningError("Couldn't reach AIRA to compare your day. You can still manage tasks manually below.");
    } finally {
      setEveningBusy(false);
    }
  }

  function toggleRow(set: Set<number>, setSet: (s: Set<number>) => void, id: number) {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSet(next);
  }

  async function saveEveningCheckIn() {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setEveningBusy(true);
    try {
      const toComplete = [...eveningConfirmedChecked, ...eveningUncertainChecked];
      for (const id of toComplete) {
        await fetch("/api/daily-tasks", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, status: "completed" }),
        });
      }
      if (carryForward) {
        await fetch("/api/daily-tasks/carry-forward", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fromDateKey: todayKey, toDateKey: carryForwardDate }),
        });
      }
      await update({ eveningCheckInDoneDate: todayKey });
      setEveningText("");
      setEveningProposal(null);
      refreshTasks();
    } catch {
      setEveningError("Couldn't save your check-in — try again.");
    } finally {
      setEveningBusy(false);
      submittingRef.current = false;
    }
  }

  function skipEvening() {
    update({ eveningCheckInSkippedDate: todayKey });
  }

  if (showMorning) {
    return (
      <DashboardCard title="AIRA Daily Planning">
        <p className="font-serif text-lg italic text-foreground">{greetingWord(new Date().getHours())}! What would you like to accomplish today?</p>
        <p className="mt-1 text-sm text-text-secondary">
          List the things you want to get done — one per line is easiest. AIRA will turn them into a structured plan.
        </p>

        {!morningProposal ? (
          <div className="mt-3 space-y-2">
            <textarea
              value={morningText}
              onChange={(e) => setMorningText(e.target.value)}
              placeholder={"Complete Mathematics revision\nStudy Physics for an hour\nFinish my English assignment\nRead my book for 20 minutes"}
              rows={4}
              className="w-full resize-none rounded-lg border border-card-border bg-background px-3 py-2 text-sm leading-relaxed outline-none focus:ring-2 focus:ring-accent-sage"
            />
            {morningError && <p className="text-xs text-red-500">{morningError}</p>}
            <div className="flex gap-2">
              <button
                onClick={submitMorningText}
                disabled={morningBusy || !morningText.trim()}
                className="rounded-full bg-dark-sage px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50"
              >
                {morningBusy ? "Thinking…" : "Plan my day"}
              </button>
              <button onClick={skipMorning} className="rounded-full border border-card-border px-4 py-1.5 text-sm text-text-secondary hover:text-foreground">
                Skip for now
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-3 space-y-2">
            <p className="text-xs text-text-muted">
              {morningSource === "ai" ? "AIRA organised these from what you wrote — review and adjust before saving." : "Couldn't reach the local AI model, so these are split plainly from your text — review before saving."}
            </p>
            <div className="space-y-2">
              {morningProposal.map((t, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2 rounded-lg border border-card-border bg-background px-3 py-2">
                  <input
                    value={t.title}
                    onChange={(e) => updateProposalRow(i, { title: e.target.value })}
                    className="min-w-[8rem] flex-1 bg-transparent text-sm outline-none"
                  />
                  <select
                    value={t.category}
                    onChange={(e) => updateProposalRow(i, { category: e.target.value as ProposedTask["category"] })}
                    className="rounded-md border border-card-border bg-card px-1.5 py-1 text-xs"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <select
                    value={t.priority}
                    onChange={(e) => updateProposalRow(i, { priority: e.target.value as ProposedTask["priority"] })}
                    className="rounded-md border border-card-border bg-card px-1.5 py-1 text-xs"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                  <button onClick={() => removeProposalRow(i)} className="text-xs text-text-muted hover:text-red-500">Remove</button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                onClick={confirmMorningPlan}
                disabled={morningBusy || morningProposal.length === 0}
                className="rounded-full bg-dark-sage px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50"
              >
                {morningBusy ? "Saving…" : "Save my plan"}
              </button>
              <button onClick={() => setMorningProposal(null)} className="rounded-full border border-card-border px-4 py-1.5 text-sm text-text-secondary hover:text-foreground">
                Back
              </button>
            </div>
          </div>
        )}
      </DashboardCard>
    );
  }

  return (
    <DashboardCard title="AIRA Evening Check-in">
      <StaticWaveform />
      <p className="font-serif text-lg italic text-foreground">{greetingWord(new Date().getHours())}! How did your day go?</p>
      <p className="mt-1 text-sm text-text-secondary">Tell me naturally — I&apos;ll match it against today&apos;s plan, and ask before marking anything uncertain as done.</p>

      {!eveningProposal ? (
        <div className="mt-3 space-y-2">
          <textarea
            value={eveningText}
            onChange={(e) => setEveningText(e.target.value)}
            placeholder="I finished my Mathematics revision and read for 20 minutes. Didn't get to the English assignment."
            rows={3}
            className="w-full resize-none rounded-lg border border-card-border bg-background px-3 py-2 text-sm leading-relaxed outline-none focus:ring-2 focus:ring-accent-sage"
          />
          {eveningError && <p className="text-xs text-red-500">{eveningError}</p>}
          <div className="flex gap-2">
            <button
              onClick={submitEveningText}
              disabled={eveningBusy || !eveningText.trim()}
              className="rounded-full bg-dark-sage px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50"
            >
              {eveningBusy ? "Comparing…" : "Check it off"}
            </button>
            <button onClick={skipEvening} className="rounded-full border border-card-border px-4 py-1.5 text-sm text-text-secondary hover:text-foreground">
              Not now
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          {eveningProposal.summary && <p className="text-sm italic text-text-secondary">&quot;{eveningProposal.summary}&quot;</p>}

          {eveningProposal.confirmed.length > 0 && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-deep-sage">Looks completed</p>
              <ul className="mt-1 space-y-1">
                {eveningProposal.confirmed.map((t) => (
                  <li key={t.id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={eveningConfirmedChecked.has(t.id)} onChange={() => toggleRow(eveningConfirmedChecked, setEveningConfirmedChecked, t.id)} />
                    <span className="text-text-body">{t.title}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {eveningProposal.uncertain.length > 0 && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-gold">Not sure — confirm if done</p>
              <ul className="mt-1 space-y-1">
                {eveningProposal.uncertain.map((t) => (
                  <li key={t.id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={eveningUncertainChecked.has(t.id)} onChange={() => toggleRow(eveningUncertainChecked, setEveningUncertainChecked, t.id)} />
                    <span className="text-text-body">{t.title}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {eveningProposal.notMentioned.length > 0 && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Still unfinished</p>
              <ul className="mt-1 space-y-1">
                {eveningProposal.notMentioned.map((t) => (
                  <li key={t.id} className="text-sm text-text-body">{t.title}</li>
                ))}
              </ul>
              <label className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-text-secondary">
                <input type="checkbox" checked={carryForward} onChange={(e) => setCarryForward(e.target.checked)} />
                Move unfinished tasks to
                <input
                  type="date"
                  value={carryForwardDate}
                  min={localDateKey()}
                  disabled={!carryForward}
                  onChange={(e) => e.target.value && setCarryForwardDate(e.target.value)}
                  className="rounded-md border border-card-border bg-card px-1.5 py-0.5 text-xs disabled:opacity-50"
                />
                <span className="text-text-muted">
                  ({carryForwardDate === localDateKey(addDays(startOfLocalDay(), 1)) ? "tomorrow" : carryForwardDate})
                </span>
              </label>
            </div>
          )}

          {eveningError && <p className="text-xs text-red-500">{eveningError}</p>}

          <div className="flex gap-2">
            <button
              onClick={saveEveningCheckIn}
              disabled={eveningBusy}
              className="rounded-full bg-dark-sage px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50"
            >
              {eveningBusy ? "Saving…" : "Save check-in"}
            </button>
            <button onClick={() => setEveningProposal(null)} className="rounded-full border border-card-border px-4 py-1.5 text-sm text-text-secondary hover:text-foreground">
              Back
            </button>
          </div>
        </div>
      )}
    </DashboardCard>
  );
}
