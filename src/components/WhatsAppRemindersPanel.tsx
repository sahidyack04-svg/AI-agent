"use client";

import { useEffect, useState } from "react";
import { useSettings } from "@/hooks/useSettings";

type WhatsAppStatus = {
  appId: string | null;
  accessToken: boolean;
  phoneNumberId: boolean;
  businessAccountId: boolean;
  recipientNumber: boolean;
  recipientNumberMasked: string | null;
  verifyToken: boolean;
  appSecret: boolean;
  templateName: string;
  templateLang: string;
  configured: boolean;
  missing: string[];
};

type Category = "study" | "timetable" | "assignment" | "exam" | "revision";

type ReminderRow = {
  id: number;
  text: string;
  dueAt: string;
  channel: string;
  repeat: string;
  status: string;
  done: boolean;
  category: Category | null;
  lastError: string | null;
  deliveryStatus: string | null;
  deliveryError: string | null;
};

const CATEGORY_DEFS: { id: Category; label: string; description: string; icon: React.ReactNode }[] = [
  { id: "study", label: "Daily Study Reminder", description: "A daily nudge to sit down and study.", icon: <BookIcon /> },
  { id: "timetable", label: "Timetable Reminder", description: "Alerts before your scheduled classes.", icon: <CalendarIcon /> },
  { id: "assignment", label: "Assignment Reminder", description: "Don't miss an assignment deadline.", icon: <ClipboardIcon /> },
  { id: "exam", label: "Examination Reminder", description: "Advance notice before exam day.", icon: <FlagIcon /> },
  { id: "revision", label: "Revision Reminder", description: "Scheduled time to revisit older topics.", icon: <RefreshIcon /> },
];

function StatusDot({ ok }: { ok: boolean }) {
  return <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${ok ? "bg-green-500" : "bg-red-500"}`} />;
}

function WhatsAppGlyph() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="text-deep-sage">
      <path d="M20 12a8 8 0 1 1-14.5-4.6L4 20l4.8-1.4A8 8 0 0 1 20 12Z" strokeLinejoin="round" />
      <path d="M9 10.5c.3 2 2.4 4 4.5 4.3" strokeLinecap="round" />
    </svg>
  );
}

function iconProps() {
  return { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8 } as const;
}
function BookIcon() {
  return <svg {...iconProps()}><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5v-16Z" /><path d="M4 5.5v16" /></svg>;
}
function CalendarIcon() {
  return <svg {...iconProps()}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" strokeLinecap="round" /></svg>;
}
function ClipboardIcon() {
  return <svg {...iconProps()}><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4V3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1" /><path d="M8 11h8M8 15h5" strokeLinecap="round" /></svg>;
}
function FlagIcon() {
  return <svg {...iconProps()}><path d="M5 21V4" strokeLinecap="round" /><path d="M5 4h13l-3 4 3 4H5" strokeLinejoin="round" /></svg>;
}
function RefreshIcon() {
  return <svg {...iconProps()}><path d="M21 12a9 9 0 1 1-3-6.7" strokeLinecap="round" /><path d="M21 3v6h-6" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function SetupStep({
  n,
  title,
  done,
  children,
}: {
  n: number;
  title: string;
  done: boolean;
  children: React.ReactNode;
}) {
  return (
    <details className="group rounded-[10px] border border-card-border bg-background px-3 py-2.5 open:bg-card">
      <summary className="flex cursor-pointer list-none items-center gap-2.5 text-sm">
        <span
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-medium ${
            done ? "bg-dark-sage text-white" : "bg-light-sage text-deep-sage"
          }`}
        >
          {done ? "✓" : n}
        </span>
        <span className="flex-1 font-medium text-foreground">{title}</span>
        <span className="text-xs text-text-muted group-open:hidden">Show</span>
        <span className="hidden text-xs text-text-muted group-open:inline">Hide</span>
      </summary>
      <div className="mt-2 space-y-1.5 pl-8 text-xs text-text-secondary">{children}</div>
    </details>
  );
}

const REPEAT_OPTIONS = ["once", "daily", "weekly"] as const;

function ReminderForm({
  defaultCategory,
  onCreated,
  onCancel,
}: {
  defaultCategory: Category | null;
  onCreated: () => void;
  onCancel?: () => void;
}) {
  const [text, setText] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("18:00");
  const [repeat, setRepeat] = useState<(typeof REPEAT_OPTIONS)[number]>("once");
  const [channel, setChannel] = useState<"app" | "whatsapp">("whatsapp");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!text.trim()) return setFormError("Enter a reminder message.");
    if (!date) return setFormError("Pick a date.");
    const dueAt = new Date(`${date}T${time}:00`);
    if (Number.isNaN(dueAt.getTime())) return setFormError("That date/time isn't valid.");

    setSaving(true);
    try {
      const res = await fetch("/api/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: text.trim(), dueAt: dueAt.toISOString(), channel, repeat, category: defaultCategory }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setFormError(d.error ?? "Couldn't save this reminder.");
        return;
      }
      onCreated();
    } catch {
      setFormError("Couldn't save this reminder. Check your connection.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <input
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Reminder message, e.g. Revise Chemistry — Chapter 4"
        className="w-full rounded-lg border border-card-border bg-card px-2.5 py-1.5 text-sm"
      />
      <div className="flex flex-wrap gap-2">
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="rounded-lg border border-card-border bg-card px-2.5 py-1.5 text-xs"
        />
        <input
          type="time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          className="rounded-lg border border-card-border bg-card px-2.5 py-1.5 text-xs"
        />
        <select
          value={repeat}
          onChange={(e) => setRepeat(e.target.value as typeof repeat)}
          className="rounded-lg border border-card-border bg-card px-2.5 py-1.5 text-xs capitalize"
        >
          {REPEAT_OPTIONS.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
        <select
          value={channel}
          onChange={(e) => setChannel(e.target.value as typeof channel)}
          className="rounded-lg border border-card-border bg-card px-2.5 py-1.5 text-xs capitalize"
        >
          <option value="whatsapp">WhatsApp</option>
          <option value="app">In-app only</option>
        </select>
      </div>
      <div className="flex items-center justify-end gap-2">
        {onCancel && (
          <button type="button" onClick={onCancel} className="rounded-lg border border-card-border px-3 py-1.5 text-xs hover:bg-background">
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-dark-sage px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save reminder"}
        </button>
      </div>
      {formError && <p className="text-xs text-red-500">{formError}</p>}
    </form>
  );
}

function ConfigureDialog({
  category,
  onClose,
  onCreated,
}: {
  category: (typeof CATEGORY_DEFS)[number];
  onClose: () => void;
  onCreated: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/20 p-4" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-[14px] border border-card-border bg-card p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-medium text-foreground">{category.label}</h3>
          <button onClick={onClose} className="text-text-muted hover:text-foreground">✕</button>
        </div>
        <ReminderForm defaultCategory={category.id} onCreated={onCreated} onCancel={onClose} />
      </div>
    </div>
  );
}

function EditDialog({
  reminder,
  onClose,
  onSaved,
}: {
  reminder: ReminderRow;
  onClose: () => void;
  onSaved: () => void;
}) {
  const due = new Date(reminder.dueAt);
  const pad = (n: number) => String(n).padStart(2, "0");
  const [text, setText] = useState(reminder.text);
  const [date, setDate] = useState(`${due.getFullYear()}-${pad(due.getMonth() + 1)}-${pad(due.getDate())}`);
  const [time, setTime] = useState(`${pad(due.getHours())}:${pad(due.getMinutes())}`);
  const [repeat, setRepeat] = useState<(typeof REPEAT_OPTIONS)[number]>(
    (reminder.repeat as (typeof REPEAT_OPTIONS)[number]) ?? "once"
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!text.trim()) return setFormError("Enter a reminder message.");
    if (!date) return setFormError("Pick a date.");
    const dueAt = new Date(`${date}T${time}:00`);
    if (Number.isNaN(dueAt.getTime())) return setFormError("That date/time isn't valid.");

    setSaving(true);
    try {
      const res = await fetch("/api/reminders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: reminder.id, text: text.trim(), dueAt: dueAt.toISOString(), repeat }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setFormError(d.error ?? "Couldn't save changes.");
        return;
      }
      onSaved();
    } catch {
      setFormError("Couldn't save changes. Check your connection.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/20 p-4" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-[14px] border border-card-border bg-card p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-medium text-foreground">Edit reminder</h3>
          <button onClick={onClose} className="text-text-muted hover:text-foreground">✕</button>
        </div>
        <form onSubmit={submit} className="space-y-3">
          <input
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="w-full rounded-lg border border-card-border bg-card px-2.5 py-1.5 text-sm"
          />
          <div className="flex flex-wrap gap-2">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-lg border border-card-border bg-card px-2.5 py-1.5 text-xs"
            />
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="rounded-lg border border-card-border bg-card px-2.5 py-1.5 text-xs"
            />
            <select
              value={repeat}
              onChange={(e) => setRepeat(e.target.value as typeof repeat)}
              className="rounded-lg border border-card-border bg-card px-2.5 py-1.5 text-xs capitalize"
            >
              {REPEAT_OPTIONS.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-card-border px-3 py-1.5 text-xs hover:bg-background">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-dark-sage px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save changes"}
            </button>
          </div>
          {formError && <p className="text-xs text-red-500">{formError}</p>}
        </form>
      </div>
    </div>
  );
}

const DELIVERY_LABELS: Record<string, { label: string; className: string }> = {
  submitted: { label: "Submitted", className: "text-amber-600" },
  delivered: { label: "Delivered", className: "text-green-600" },
  read: { label: "Read", className: "text-green-600" },
  failed: { label: "Delivery failed", className: "text-red-500" },
};

function DeliveryBadge({ reminder }: { reminder: ReminderRow }) {
  if (reminder.status !== "sent" && reminder.status !== "scheduled") return null;
  if (!reminder.deliveryStatus) {
    if (reminder.status === "sent") return <span className="text-amber-600">· Submitted to Meta (no delivery confirmation yet)</span>;
    return null;
  }
  const info = DELIVERY_LABELS[reminder.deliveryStatus];
  if (!info) return null;
  return <span className={info.className}>· {info.label}</span>;
}

function StatTile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-[10px] border border-card-border bg-background px-3 py-2.5 text-center">
      <p className="text-lg font-semibold text-foreground">{value}</p>
      <p className="text-[11px] text-text-muted">{label}</p>
    </div>
  );
}

export default function WhatsAppRemindersPanel() {
  const { settings, update } = useSettings();
  const [status, setStatus] = useState<WhatsAppStatus | null>(null);
  const [lastChecked, setLastChecked] = useState<Date | null>(null);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [testOk, setTestOk] = useState(false);
  const [testing, setTesting] = useState(false);
  const [reminders, setReminders] = useState<ReminderRow[]>([]);
  const [showNewForm, setShowNewForm] = useState(false);
  const [configuring, setConfiguring] = useState<(typeof CATEGORY_DEFS)[number] | null>(null);
  const [editing, setEditing] = useState<ReminderRow | null>(null);
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  function loadStatus() {
    fetch("/api/whatsapp/status")
      .then((r) => r.json())
      .then((d) => {
        setStatus(d);
        setLastChecked(new Date());
      });
  }
  function loadReminders() {
    fetch("/api/reminders").then((r) => r.json()).then(setReminders);
  }
  useEffect(() => {
    loadStatus();
    loadReminders();
  }, []);

  async function sendTest() {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/whatsapp/test", { method: "POST" });
      const data = await res.json();
      setTestOk(res.ok);
      setTestResult(res.ok ? `Submitted to Meta — message id ${data.messageId}` : `Failed: ${data.error}`);
    } catch {
      setTestOk(false);
      setTestResult("Failed: request error");
    } finally {
      setTesting(false);
    }
  }

  async function act(id: number, action: "confirm" | "cancel" | "pause") {
    await fetch("/api/reminders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action }),
    });
    loadReminders();
  }
  async function remove(id: number) {
    await fetch(`/api/reminders?id=${id}`, { method: "DELETE" });
    loadReminders();
  }

  const enabledCategories = new Set(settings.enabledReminderCategories.split(",").filter(Boolean));
  function toggleCategory(id: Category) {
    const next = new Set(enabledCategories);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    update({ enabledReminderCategories: [...next].join(",") });
  }

  if (!status) return <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading…</div>;

  const active = reminders.filter((r) => r.status === "scheduled" || r.status === "pending_confirmation");
  const upcoming = active.filter((r) => new Date(r.dueAt).getTime() - (nowMs ?? 0) < 7 * 86_400_000);
  const sent = reminders.filter((r) => r.status === "sent");
  const failed = reminders.filter((r) => r.lastError || r.status === "failed");

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-3.5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-light-sage">
          <WhatsAppGlyph />
        </span>
        <div>
          <h1 className="font-serif text-2xl italic tracking-tight text-foreground">WhatsApp Reminders</h1>
          <p className="mt-0.5 text-sm text-text-secondary">Stay organised with helpful reminders delivered to your WhatsApp.</p>
        </div>
      </div>

      {/* Connection card */}
      <div className="rounded-[14px] border border-card-border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <StatusDot ok={status.configured} />
            <span className="text-sm font-medium text-foreground">
              {status.configured ? "Connected" : "Not connected"}
            </span>
            {status.recipientNumberMasked && (
              <span className="text-xs text-text-muted">· {status.recipientNumberMasked}</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button onClick={loadStatus} className="rounded-full border border-card-border px-3 py-1.5 text-xs hover:bg-background">
              Refresh
            </button>
            <button
              onClick={sendTest}
              disabled={!status.configured || testing}
              className="rounded-full bg-dark-sage px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-50"
            >
              {testing ? "Sending…" : "Send test message"}
            </button>
          </div>
        </div>
        <p className="mt-2.5 text-[11px] text-text-muted">
          Scheduled sends run every minute while this computer&apos;s AIRA server is running. For delivery that
          continues after you close the app or turn this computer off, the project includes a
          <code className="mx-1 rounded bg-background px-1 py-0.5">/api/cron/reminders</code>
          endpoint ready for an external scheduler (e.g. Vercel Cron) once AIRA is hosted — see the project&apos;s
          deployment notes.
        </p>
        {lastChecked && <p className="mt-2.5 text-[11px] text-text-muted">Last checked {lastChecked.toLocaleTimeString()}</p>}
        {testResult && (
          <p className={`mt-2.5 text-xs ${testOk ? "text-green-600" : "text-red-500"}`}>{testResult}</p>
        )}
        {testOk && (
          <p className="mt-1 text-[11px] text-text-muted">
            This confirms Meta <em>accepted</em> the message for sending — not that it reached the device. Check the reminder&apos;s delivery badge below once Meta&apos;s status webhook is wired up.
          </p>
        )}
        {status.appId && <p className="mt-2.5 text-[11px] text-text-muted">Meta App ID: {status.appId}</p>}
        {status.missing.length > 0 && (
          <div className="mt-3 rounded-[10px] border border-dashed border-card-border bg-background px-3 py-2.5">
            <p className="text-xs font-medium text-foreground">Missing configuration</p>
            <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[11px] text-text-secondary">
              {status.missing.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
            <p className="mt-1.5 text-[11px] text-text-muted">Add these to .env in the project root, then restart the dev server.</p>
          </div>
        )}
      </div>

      {/* Overview */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile label="Active" value={active.length} />
        <StatTile label="Upcoming (7d)" value={upcoming.length} />
        <StatTile label="Sent" value={sent.length} />
        <StatTile label="Failed" value={failed.length} />
      </div>

      {/* Guided setup */}
      <div className="space-y-3">
        <h2 className="text-sm font-medium text-foreground">Guided setup</h2>
        <div className="space-y-2">
          <SetupStep n={1} title="Meta App (done)" done={Boolean(status.appId)}>
            <p>Your Meta App &quot;AIRA&quot; (App ID {status.appId ?? "—"}) is already created. This ID identifies the app but isn&apos;t itself a credential for sending messages.</p>
          </SetupStep>
          <SetupStep n={2} title="Business Account & Phone Number" done={status.phoneNumberId && status.businessAccountId}>
            <p>In Meta&apos;s App Dashboard → WhatsApp → API Setup, copy the <strong>Phone number ID</strong> and the <strong>WhatsApp Business Account ID</strong>. Under &quot;To&quot;, add your own number as a verified test recipient (you&apos;ll get an OTP to confirm it).</p>
          </SetupStep>
          <SetupStep n={3} title="Access Token" done={status.accessToken}>
            <p>Use the temporary 24h token to start, or create a System User in Business Settings for a permanent one. Set WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_BUSINESS_ACCOUNT_ID and WHATSAPP_RECIPIENT_NUMBER (E.164, e.g. +91...) in .env, then restart the app.</p>
          </SetupStep>
          <SetupStep n={4} title="Test Message" done={testOk}>
            <p>Once configured, use &quot;Send test message&quot; above. Beyond the default &quot;hello_world&quot; sample, submit a real reminder template (e.g. a &quot;reminder_notification&quot; utility template with a text placeholder) for Meta&apos;s approval.</p>
          </SetupStep>
          <SetupStep n={5} title="Delivery-status webhook (optional)" done={status.verifyToken && status.appSecret}>
            <p>
              To see real Delivered/Read confirmations (not just &quot;submitted&quot;), expose <code>/api/whatsapp/webhook</code> over HTTPS (e.g. with a tunnel like ngrok while developing), then in App Dashboard → WhatsApp → Configuration add that URL plus a verify token you invent yourself as <code>WHATSAPP_VERIFY_TOKEN</code>. Add the app&apos;s App Secret as <code>WHATSAPP_APP_SECRET</code> to verify callbacks are really from Meta.
            </p>
          </SetupStep>
          <SetupStep n={6} title="Enable Reminders" done={active.length > 0 || settings.whatsappDiscoverySummary}>
            <p>Turn on categories below, the daily digest, or add your own reminders — all deliver over WhatsApp once connected above.</p>
          </SetupStep>
        </div>
      </div>

      {/* Reminder categories */}
      <div className="space-y-3">
        <h2 className="text-sm font-medium text-foreground">Reminder categories</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CATEGORY_DEFS.map((c) => {
            const enabled = enabledCategories.has(c.id);
            const count = active.filter((r) => r.category === c.id).length;
            return (
              <div key={c.id} className="flex flex-col gap-2.5 rounded-[12px] border border-card-border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-light-sage text-deep-sage">
                    {c.icon}
                  </span>
                  <button
                    onClick={() => toggleCategory(c.id)}
                    className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${enabled ? "bg-dark-sage" : "bg-card-border"}`}
                  >
                    <span
                      className="absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform"
                      style={{ transform: enabled ? "translateX(18px)" : "translateX(2px)" }}
                    />
                  </button>
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">{c.label}</p>
                  <p className="mt-0.5 text-xs text-text-secondary">{c.description}</p>
                  {count > 0 && <p className="mt-1 text-[11px] text-text-muted">{count} active</p>}
                </div>
                <button
                  onClick={() => setConfiguring(c)}
                  disabled={!enabled}
                  className="mt-auto rounded-full border border-card-border px-3 py-1.5 text-xs hover:bg-background disabled:opacity-40"
                >
                  Configure
                </button>
              </div>
            );
          })}

          <div className="flex flex-col gap-2.5 rounded-[12px] border border-dashed border-card-border bg-card p-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pale-lavender text-muted-purple">
              <PlusIcon />
            </span>
            <div>
              <p className="text-sm font-medium text-foreground">Custom Reminder</p>
              <p className="mt-0.5 text-xs text-text-secondary">Anything else, on your own schedule.</p>
            </div>
            <button
              onClick={() => setShowNewForm(true)}
              className="mt-auto rounded-full border border-card-border px-3 py-1.5 text-xs hover:bg-background"
            >
              Configure
            </button>
          </div>
        </div>
      </div>

      {/* Daily digest */}
      <div className="rounded-[14px] border border-card-border bg-card p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-foreground">Daily discovery summary</p>
            <p className="text-xs text-text-secondary">A short digest of your Discover for Me feed, each day.</p>
          </div>
          <button
            onClick={() => update({ whatsappDiscoverySummary: !settings.whatsappDiscoverySummary })}
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${settings.whatsappDiscoverySummary ? "bg-dark-sage" : "bg-card-border"}`}
          >
            <span
              className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform"
              style={{ transform: settings.whatsappDiscoverySummary ? "translateX(22px)" : "translateX(2px)" }}
            />
          </button>
        </div>
        {settings.whatsappDiscoverySummary && (
          <div className="mt-3 flex items-center gap-2">
            <label className="text-xs text-text-secondary">Delivery time</label>
            <input
              type="time"
              value={settings.discoverySummaryTime}
              onChange={(e) => update({ discoverySummaryTime: e.target.value })}
              className="rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
            />
          </div>
        )}
      </div>

      {/* Reminders list */}
      <div className="rounded-[14px] border border-card-border bg-card p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-medium text-foreground">Your reminders</h2>
          <button
            onClick={() => setShowNewForm((s) => !s)}
            className="rounded-full border border-card-border px-3 py-1.5 text-xs hover:bg-background"
          >
            {showNewForm ? "Cancel" : "+ New reminder"}
          </button>
        </div>

        {showNewForm && (
          <div className="mt-4 rounded-[10px] border border-card-border bg-background p-3">
            <ReminderForm
              defaultCategory={null}
              onCreated={() => {
                setShowNewForm(false);
                loadReminders();
              }}
            />
          </div>
        )}

        <div className="mt-4 space-y-1.5">
          {reminders.length === 0 ? (
            <p className="text-xs text-text-muted">
              None yet — add one above, or ask AIRA in chat, e.g. &quot;remind me on WhatsApp to study Biology at 6pm&quot;.
            </p>
          ) : (
            reminders.map((r) => (
              <div key={r.id} className="rounded-[10px] border border-card-border bg-background px-3 py-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-text-body">
                    {r.text} — {new Date(r.dueAt).toLocaleString()} ({r.channel}{r.repeat !== "once" ? `, ${r.repeat}` : ""})
                  </span>
                  <span className="shrink-0 text-text-muted">
                    {r.status} <DeliveryBadge reminder={r} />
                  </span>
                </div>
                {r.lastError && <p className="mt-1 text-red-500">Last error: {r.lastError}</p>}
                {r.deliveryError && <p className="mt-1 text-red-500">Delivery error: {r.deliveryError}</p>}
                <div className="mt-1 flex gap-3">
                  {r.status === "pending_confirmation" && (
                    <button onClick={() => act(r.id, "confirm")} className="text-accent-sage hover:underline">Resume</button>
                  )}
                  {r.status === "scheduled" && (
                    <button onClick={() => act(r.id, "pause")} className="text-text-muted hover:text-foreground">Pause</button>
                  )}
                  {(r.status === "scheduled" || r.status === "pending_confirmation") && (
                    <>
                      <button onClick={() => setEditing(r)} className="text-text-muted hover:text-foreground">Edit</button>
                      <button onClick={() => act(r.id, "cancel")} className="text-text-muted hover:text-red-500">Cancel</button>
                    </>
                  )}
                  <button onClick={() => remove(r.id)} className="text-text-muted hover:text-red-500">Delete</button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {configuring && (
        <ConfigureDialog
          category={configuring}
          onClose={() => setConfiguring(null)}
          onCreated={() => {
            setConfiguring(null);
            loadReminders();
          }}
        />
      )}
      {editing && (
        <EditDialog
          reminder={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            loadReminders();
          }}
        />
      )}
    </div>
  );
}

function PlusIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M12 5v14M5 12h14" strokeLinecap="round" />
    </svg>
  );
}
