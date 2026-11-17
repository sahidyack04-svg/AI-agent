"use client";

import { useEffect, useState } from "react";
import { useSettings } from "@/hooks/useSettings";
import { useSpeechSynthesis } from "@/hooks/useSpeechSynthesis";
import { setTheme, type ThemeChoice } from "@/lib/theme";
import { isSpeechRecognitionSupported, isSpeechSynthesisSupported } from "@/lib/speech";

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

      <MemorySection />

      <div className="border-t border-card-border pt-4">
        <p className="text-sm">AI model</p>
        <p className="mt-1 text-xs text-muted">Running fully locally via Ollama — no data leaves this machine, no API costs.</p>
      </div>
    </div>
  );
}
