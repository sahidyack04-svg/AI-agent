"use client";

import { useEffect, useState } from "react";
import { useSettings } from "@/hooks/useSettings";
import { useSpeechSynthesis } from "@/hooks/useSpeechSynthesis";
import { setTheme, type ThemeChoice } from "@/lib/theme";
import { isSpeechRecognitionSupported, isSpeechSynthesisSupported } from "@/lib/speech";
import { INTEREST_CATALOG } from "@/lib/discoverySources";

type MemoryEntry = { id: number; label: string; content: string; pinned: boolean };

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 rounded-full transition-colors ${checked ? "bg-gradient-to-r from-accent-blue to-accent-violet" : "bg-card-border"}`}
    >
      <span
        className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform"
        style={{ transform: checked ? "translateX(22px)" : "translateX(2px)" }}
      />
    </button>
  );
}

type InterestRow = { id: number; label: string; isCustom: boolean };

function InterestsSection() {
  const [interests, setInterests] = useState<InterestRow[]>([]);
  const [custom, setCustom] = useState("");

  function load() {
    fetch("/api/interests").then((r) => r.json()).then(setInterests);
  }
  useEffect(load, []);

  async function add(label: string) {
    if (!label.trim()) return;
    await fetch("/api/interests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: label.trim() }),
    });
    setCustom("");
    load();
  }

  async function remove(id: number) {
    await fetch(`/api/interests?id=${id}`, { method: "DELETE" });
    load();
  }

  const selectedLabels = new Set(interests.map((i) => i.label));

  return (
    <div className="border-t border-card-border pt-4 space-y-3">
      <p className="text-sm">Your interests</p>
      <p className="text-xs text-muted">Used to personalize the Discover for Me feed.</p>

      {interests.length === 0 ? (
        <p className="text-xs text-muted">None selected yet.</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {interests.map((i) => (
            <span key={i.id} className="flex items-center gap-1 rounded-full bg-background px-2 py-0.5 text-xs">
              {i.label}
              <button onClick={() => remove(i.id)} className="text-muted hover:text-red-500">×</button>
            </span>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {INTEREST_CATALOG.filter((label) => !selectedLabels.has(label)).map((label) => (
          <button
            key={label}
            onClick={() => add(label)}
            className="rounded-full border border-card-border px-2 py-0.5 text-xs text-muted hover:text-foreground"
          >
            + {label}
          </button>
        ))}
      </div>

      <div className="flex gap-2">
        <input
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          placeholder="Other interest…"
          className="flex-1 rounded-lg border border-card-border bg-background px-2 py-1.5 text-xs"
        />
        <button onClick={() => add(custom)} className="rounded-lg border border-card-border px-3 py-1.5 text-xs hover:bg-background">
          Add
        </button>
      </div>
    </div>
  );
}

function MemorySection() {
  const [entries, setEntries] = useState<MemoryEntry[]>([]);
  const [form, setForm] = useState({ label: "", content: "" });
  const [clearing, setClearing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  function load() {
    fetch("/api/memory").then((r) => r.json()).then(setEntries);
  }
  useEffect(load, []);

  async function addEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!form.label.trim() || !form.content.trim()) return;
    await fetch("/api/memory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, pinned: true }),
    });
    setForm({ label: "", content: "" });
    load();
  }

  async function removeEntry(id: number) {
    await fetch(`/api/memory?id=${id}`, { method: "DELETE" });
    load();
  }

  async function clearConversation() {
    setClearing(true);
    await fetch("/api/conversations", { method: "DELETE" });
    setClearing(false);
    setConfirmClear(false);
    window.location.reload();
  }

  return (
    <div className="border-t border-card-border pt-4 space-y-4">
      <div>
        <p className="text-sm">Long-term memory</p>
        <p className="text-xs text-muted">Facts AIRA remembers and uses in every conversation. You control what&apos;s kept.</p>
        {entries.length === 0 ? (
          <p className="mt-2 text-xs text-muted">Nothing saved yet.</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {entries.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2 rounded-lg bg-background px-3 py-1.5 text-xs">
                <span><strong>{m.label}:</strong> {m.content}</span>
                <button onClick={() => removeEntry(m.id)} className="shrink-0 text-muted hover:text-red-500">Delete</button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={addEntry} className="mt-2 flex flex-wrap gap-2">
          <input
            placeholder="Label (e.g. School)"
            value={form.label}
            onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
            className="rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
          />
          <input
            placeholder="Fact (e.g. I study at XYZ college)"
            value={form.content}
            onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
            className="flex-1 min-w-[10rem] rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
          />
          <button type="submit" className="rounded-lg border border-card-border px-3 py-1 text-xs hover:bg-background">Add</button>
        </form>
      </div>

      <div>
        <p className="text-sm">Conversation history</p>
        {!confirmClear ? (
          <button onClick={() => setConfirmClear(true)} className="mt-2 rounded-lg border border-red-500/30 px-3 py-1.5 text-xs text-red-500 hover:bg-red-500/10">
            Delete ALL conversations
          </button>
        ) : (
          <div className="mt-2 flex items-center gap-2 text-xs">
            <span>This permanently deletes every conversation and message. Are you sure?</span>
            <button disabled={clearing} onClick={clearConversation} className="rounded-lg bg-red-500 px-2 py-1 text-white">
              {clearing ? "Clearing…" : "Yes, clear it"}
            </button>
            <button onClick={() => setConfirmClear(false)} className="rounded-lg border border-card-border px-2 py-1">Cancel</button>
          </div>
        )}
      </div>
    </div>
  );
}

type WhatsAppStatus = {
  accessToken: boolean;
  phoneNumberId: boolean;
  recipientNumber: boolean;
  templateName: string;
  templateLang: string;
  configured: boolean;
};

function StatusDot({ ok }: { ok: boolean }) {
  return <span className={`inline-block h-2 w-2 rounded-full ${ok ? "bg-green-500" : "bg-red-500"}`} />;
}

function WhatsAppSection() {
  const { settings, update } = useSettings();
  const [status, setStatus] = useState<WhatsAppStatus | null>(null);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  function load() {
    fetch("/api/whatsapp/status").then((r) => r.json()).then(setStatus);
  }
  useEffect(load, []);

  async function sendTest() {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/whatsapp/test", { method: "POST" });
      const data = await res.json();
      setTestResult(res.ok ? `Sent ✓ (message id ${data.messageId})` : `Failed: ${data.error}`);
    } catch {
      setTestResult("Failed: request error");
    } finally {
      setTesting(false);
    }
  }

  if (!status) return null;

  return (
    <div className="border-t border-card-border pt-4 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm">WhatsApp reminders</p>
        <span className="flex items-center gap-1.5 text-xs text-muted">
          <StatusDot ok={status.configured} /> {status.configured ? "Configured" : "Not configured"}
        </span>
      </div>

      <ul className="space-y-1 text-xs text-muted">
        <li><StatusDot ok={status.accessToken} /> WHATSAPP_ACCESS_TOKEN</li>
        <li><StatusDot ok={status.phoneNumberId} /> WHATSAPP_PHONE_NUMBER_ID</li>
        <li><StatusDot ok={status.recipientNumber} /> WHATSAPP_RECIPIENT_NUMBER</li>
        <li>Template: {status.templateName} ({status.templateLang})</li>
      </ul>

      {!status.configured && (
        <details className="text-xs text-muted">
          <summary className="cursor-pointer text-foreground">How to set this up (requires a Meta Developer account)</summary>
          <ol className="mt-2 ml-4 list-decimal space-y-1">
            <li>Create a free Meta Developer account at developers.facebook.com and create an App with the WhatsApp product added.</li>
            <li>Meta gives you a test Phone Number ID and a temporary access token (24h) — for a permanent token, create a System User in Business Settings.</li>
            <li>Under WhatsApp → API Setup, add your own phone number as a verified test recipient (you&apos;ll get an OTP to confirm it).</li>
            <li>For anything beyond the default &quot;hello_world&quot; sample template, create and submit a message template (e.g. a &quot;reminder_notification&quot; utility template with a text placeholder) for Meta&apos;s approval.</li>
            <li>Set WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_RECIPIENT_NUMBER (E.164 format, e.g. +91...), and optionally WHATSAPP_TEMPLATE_NAME / WHATSAPP_TEMPLATE_LANG in .env, then restart the app.</li>
          </ol>
        </details>
      )}

      <button
        onClick={sendTest}
        disabled={!status.configured || testing}
        className="rounded-lg border border-card-border px-3 py-1.5 text-xs hover:bg-background disabled:opacity-50"
      >
        {testing ? "Sending…" : "Send test message"}
      </button>
      {testResult && <p className="text-xs text-muted">{testResult}</p>}

      <div className="flex items-center justify-between border-t border-card-border pt-3">
        <div>
          <p className="text-sm">Daily discovery summary via WhatsApp</p>
          <p className="text-xs text-muted">Sends a short digest of your Discover for Me feed.</p>
        </div>
        <Toggle checked={settings.whatsappDiscoverySummary} onChange={(v) => update({ whatsappDiscoverySummary: v })} />
      </div>
      {settings.whatsappDiscoverySummary && (
        <div className="flex items-center gap-2">
          <label className="text-xs text-muted">Delivery time</label>
          <input
            type="time"
            value={settings.discoverySummaryTime}
            onChange={(e) => update({ discoverySummaryTime: e.target.value })}
            className="rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
          />
        </div>
      )}
    </div>
  );
}

type ReminderRow = {
  id: number;
  text: string;
  dueAt: string;
  channel: string;
  repeat: string;
  status: string;
  lastError: string | null;
};

function RemindersSection() {
  const [reminders, setReminders] = useState<ReminderRow[]>([]);

  function load() {
    fetch("/api/reminders").then((r) => r.json()).then(setReminders);
  }
  useEffect(load, []);

  async function act(id: number, action: "confirm" | "cancel") {
    await fetch("/api/reminders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action }),
    });
    load();
  }

  async function remove(id: number) {
    await fetch(`/api/reminders?id=${id}`, { method: "DELETE" });
    load();
  }

  if (reminders.length === 0) {
    return (
      <div className="border-t border-card-border pt-4">
        <p className="text-sm">Reminders</p>
        <p className="mt-1 text-xs text-muted">None yet — ask AIRA in chat, e.g. &quot;remind me on WhatsApp to study Biology at 6pm&quot;.</p>
      </div>
    );
  }

  return (
    <div className="border-t border-card-border pt-4 space-y-2">
      <p className="text-sm">Reminders</p>
      <ul className="space-y-1.5">
        {reminders.map((r) => (
          <li key={r.id} className="rounded-lg bg-background px-3 py-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span>
                {r.text} — {new Date(r.dueAt).toLocaleString()} ({r.channel}{r.repeat !== "once" ? `, ${r.repeat}` : ""})
              </span>
              <span className="shrink-0 text-muted">{r.status}</span>
            </div>
            {r.lastError && <p className="mt-1 text-red-500">Last error: {r.lastError}</p>}
            <div className="mt-1 flex gap-2">
              {r.status === "pending_confirmation" && (
                <button onClick={() => act(r.id, "confirm")} className="text-accent-blue hover:underline">Confirm</button>
              )}
              {(r.status === "scheduled" || r.status === "pending_confirmation") && (
                <button onClick={() => act(r.id, "cancel")} className="text-muted hover:text-red-500">Cancel</button>
              )}
              <button onClick={() => remove(r.id)} className="text-muted hover:text-red-500">Delete</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

const LANGUAGES = [
  { code: "en-US", label: "English (US)" },
  { code: "en-GB", label: "English (UK)" },
  { code: "en-IN", label: "English (India)" },
  { code: "ta-IN", label: "Tamil" },
  { code: "hi-IN", label: "Hindi" },
  { code: "es-ES", label: "Spanish" },
  { code: "fr-FR", label: "French" },
];

export default function SettingsPanel() {
  const { settings, update } = useSettings();
  const tts = useSpeechSynthesis();
  const [stt, setStt] = useState(false);
  const [ttsSupported, setTtsSupported] = useState(false);
  const [nameDraft, setNameDraft] = useState(settings.userName ?? "");

  useEffect(() => {
    setStt(isSpeechRecognitionSupported());
    setTtsSupported(isSpeechSynthesisSupported());
  }, []);

  useEffect(() => {
    setNameDraft(settings.userName ?? "");
  }, [settings.userName]);

  return (
    <div className="space-y-5 rounded-2xl border border-card-border bg-card p-5">
      <h2 className="text-sm font-medium">Settings</h2>

      <div className="space-y-2">
        <p className="text-sm">Your name</p>
        <div className="flex gap-2">
          <input
            autoComplete="off"
            name="aira-settings-name"
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            className="flex-1 rounded-lg border border-card-border bg-background px-2 py-1.5 text-sm"
          />
          <button
            onClick={() => nameDraft.trim() && update({ userName: nameDraft.trim() })}
            className="rounded-lg border border-card-border px-3 py-1.5 text-xs hover:bg-background"
          >
            Save
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm">Voice responses</p>
          <p className="text-xs text-muted">AIRA speaks its replies aloud.</p>
        </div>
        <Toggle checked={settings.voiceEnabled} onChange={(v) => update({ voiceEnabled: v })} />
      </div>

      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm">Auto-greeting</p>
          <p className="text-xs text-muted">Greet you automatically when you open AIRA.</p>
        </div>
        <Toggle checked={settings.autoGreeting} onChange={(v) => update({ autoGreeting: v })} />
      </div>

      {ttsSupported && (
        <div className="space-y-2">
          <p className="text-sm">Preferred voice</p>
          <select
            value={settings.preferredVoice ?? ""}
            onChange={(e) => update({ preferredVoice: e.target.value || null })}
            className="w-full rounded-lg border border-card-border bg-background px-2 py-1.5 text-sm"
          >
            <option value="">System default</option>
            {tts.voices.map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>
            ))}
          </select>

          <p className="text-sm">Speech speed: {settings.speechRate.toFixed(1)}x</p>
          <input
            type="range"
            min={0.5}
            max={1.8}
            step={0.1}
            value={settings.speechRate}
            onChange={(e) => update({ speechRate: Number(e.target.value) })}
            className="w-full"
          />

          <p className="text-sm">Speech volume: {Math.round(settings.speechVolume * 100)}%</p>
          <input
            type="range"
            min={0}
            max={1}
            step={0.1}
            value={settings.speechVolume}
            onChange={(e) => update({ speechVolume: Number(e.target.value) })}
            className="w-full"
          />

          <button
            onClick={() =>
              tts.speak("Hi, I'm AIRA. This is how I sound.", {
                rate: settings.speechRate,
                volume: settings.speechVolume,
                voiceURI: settings.preferredVoice,
              })
            }
            className="rounded-lg border border-card-border px-3 py-1.5 text-xs hover:bg-background"
          >
            Test voice
          </button>
        </div>
      )}

      {stt && (
        <div className="space-y-2">
          <p className="text-sm">Speech recognition language</p>
          <select
            value={settings.speechLang}
            onChange={(e) => update({ speechLang: e.target.value })}
            className="w-full rounded-lg border border-card-border bg-background px-2 py-1.5 text-sm"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>{l.label}</option>
            ))}
          </select>
        </div>
      )}

      <div className="flex items-center justify-between">
        <p className="text-sm">Appearance</p>
        <select
          value={settings.theme}
          onChange={(e) => {
            const next = e.target.value as ThemeChoice;
            update({ theme: next });
            setTheme(next);
          }}
          className="rounded-lg border border-card-border bg-background px-2 py-1.5 text-sm"
        >
          <option value="system">Auto</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </div>

      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm">Galaxy background intensity</p>
          <p className="text-xs text-muted">Stars/nebula only show in dark mode.</p>
        </div>
        <select
          value={settings.galaxyIntensity}
          onChange={(e) => update({ galaxyIntensity: e.target.value as typeof settings.galaxyIntensity })}
          className="rounded-lg border border-card-border bg-background px-2 py-1.5 text-sm"
        >
          <option value="off">Off</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>
      </div>

      <div className="border-t border-card-border pt-4">
        <p className="text-sm">Voice capabilities in this browser</p>
        <ul className="mt-2 space-y-1 text-xs text-muted">
          <li>Speech recognition (microphone input): {stt ? "Supported ✓" : "Not supported ✗"}</li>
          <li>Speech synthesis (spoken replies): {ttsSupported ? "Supported ✓" : "Not supported ✗"}</li>
        </ul>
        {(!stt || !ttsSupported) && (
          <p className="mt-2 text-xs text-muted">For full voice support, use a recent version of Chrome or Edge.</p>
        )}
      </div>

      <InterestsSection />
      <MemorySection />
      <WhatsAppSection />
      <RemindersSection />

      <div className="border-t border-card-border pt-4">
        <p className="text-sm">AI model</p>
        <p className="mt-1 text-xs text-muted">Running fully locally via Ollama — no data leaves this machine, no API costs.</p>
      </div>
    </div>
  );
}
