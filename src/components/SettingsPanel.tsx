"use client";

import { useEffect, useState } from "react";
import { useSettings, resetSettingsCache, type Settings } from "@/hooks/useSettings";
import { useSpeechSynthesis } from "@/hooks/useSpeechSynthesis";
import { setAccent, setTheme, type AccentChoice, type ThemeChoice } from "@/lib/theme";
import { SEASONAL_THEME_CONFIG, SEASONAL_THEME_IDS } from "@/lib/seasonalThemes";
import { isSpeechRecognitionSupported, isSpeechSynthesisSupported } from "@/lib/speech";
import { INTEREST_CATALOG } from "@/lib/discoverySources";
import { signOut, useSession } from "@/lib/authClient";

const MIN_PASSWORD_LENGTH = 8;

function ChangePasswordForm() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccess(false);

    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setError(`New password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New password and confirmation don't match.");
      return;
    }

    setSubmitting(true);
    try {
      // Better Auth's own built-in /change-password endpoint: verifies
      // currentPassword server-side against the stored hash, hashes
      // newPassword the same way every other password is hashed, and (with
      // revokeOtherSessions) invalidates every other session for this
      // account while keeping this one authenticated.
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword, revokeOtherSessions: true }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.message || data?.error || "Couldn't change your password. Check your current password.");
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't change your password.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <p className="text-sm">Change password</p>
      <input
        type="password"
        autoComplete="current-password"
        required
        value={currentPassword}
        onChange={(e) => setCurrentPassword(e.target.value)}
        placeholder="Current password"
        className="w-full rounded-lg border border-card-border bg-background px-2 py-1.5 text-sm"
      />
      <input
        type="password"
        autoComplete="new-password"
        required
        minLength={MIN_PASSWORD_LENGTH}
        value={newPassword}
        onChange={(e) => setNewPassword(e.target.value)}
        placeholder={`New password (min. ${MIN_PASSWORD_LENGTH} characters)`}
        className="w-full rounded-lg border border-card-border bg-background px-2 py-1.5 text-sm"
      />
      <input
        type="password"
        autoComplete="new-password"
        required
        value={confirmPassword}
        onChange={(e) => setConfirmPassword(e.target.value)}
        placeholder="Confirm new password"
        className="w-full rounded-lg border border-card-border bg-background px-2 py-1.5 text-sm"
      />
      {error && <p className="text-xs text-red-500">{error}</p>}
      {success && <p className="text-xs text-accent-sage">Password changed. Other devices have been signed out.</p>}
      <button
        type="submit"
        disabled={submitting || !currentPassword || newPassword.length < MIN_PASSWORD_LENGTH}
        className="rounded-lg border border-card-border px-3 py-1.5 text-xs hover:bg-background disabled:opacity-50"
      >
        {submitting ? "Changing…" : "Change password"}
      </button>
    </form>
  );
}

function AccountSection() {
  const { data: session } = useSession();
  const { settings } = useSettings();
  const [signingOut, setSigningOut] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    // A guest profile has no email/password to come back with, so the next
    // person on this browser gets the plain name screen (the normal "shared
    // computer" case); a registered account still has real credentials to
    // sign back in with, so it goes to the email/password page instead.
    const nextPath = settings.isGuest ? "/welcome" : "/sign-in";
    await signOut();
    resetSettingsCache();
    // A hard navigation (not router.push) so every client-side module-level
    // cache — not just this one — starts clean for whichever account signs
    // in next on this browser tab, instead of relying on each cache to know
    // to reset itself.
    window.location.href = nextPath;
  }

  return (
    <div className="space-y-3 border-b border-card-border pb-4">
      <p className="text-sm">Account</p>
      {settings.isGuest ? (
        <p className="text-xs text-muted">
          This profile was created with just a name, so it identifies this browser, not your real-world identity — anyone using this
          browser can reach it until you sign out. It&apos;s tied to this browser&apos;s session, with no email or password of its
          own; signing out here can&apos;t be undone from a different device. To use AIRA on another device, visit{" "}
          <span className="font-mono">/sign-up</span> there to create a full account with an email and password instead.
        </p>
      ) : (
        <p className="text-xs text-muted">{session?.user?.email ?? "Loading…"}</p>
      )}
      <div className="flex gap-2">
        {!settings.isGuest && (
          <button
            onClick={() => setShowChangePassword((v) => !v)}
            className="rounded-lg border border-card-border px-3 py-1.5 text-xs hover:bg-background"
          >
            {showChangePassword ? "Hide" : "Change password"}
          </button>
        )}
        <button
          onClick={handleSignOut}
          disabled={signingOut}
          className="rounded-lg border border-card-border px-3 py-1.5 text-xs hover:bg-background disabled:opacity-50"
        >
          {signingOut ? "Signing out…" : "Sign out"}
        </button>
      </div>
      {showChangePassword && !settings.isGuest && <ChangePasswordForm />}
    </div>
  );
}

type MemoryCategory = "preference" | "goal" | "project" | "instruction" | "context" | "plan" | "other";
type MemoryEntry = {
  id: number;
  label: string;
  content: string;
  pinned: boolean;
  category: MemoryCategory;
  source: "user_explicit" | "ai_inferred";
  createdAt: string;
  updatedAt: string;
};
const MEMORY_CATEGORIES: MemoryCategory[] = ["preference", "goal", "project", "instruction", "context", "plan", "other"];

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 rounded-full transition-colors ${checked ? "bg-gradient-to-r from-accent-sage to-accent-lavender" : "bg-card-border"}`}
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
  const [form, setForm] = useState({ label: "", content: "", category: "other" as MemoryCategory });
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<MemoryCategory | "all">("all");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState({ label: "", content: "", category: "other" as MemoryCategory, pinned: true });
  const [confirmClearMemory, setConfirmClearMemory] = useState(false);
  const [clearingMemory, setClearingMemory] = useState(false);

  const [clearing, setClearing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  function load() {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (categoryFilter !== "all") params.set("category", categoryFilter);
    fetch(`/api/memory?${params}`).then((r) => r.json()).then(setEntries);
  }
  useEffect(load, [query, categoryFilter]);

  async function addEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!form.label.trim() || !form.content.trim()) return;
    await fetch("/api/memory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, pinned: true, source: "user_explicit" }),
    });
    setForm({ label: "", content: "", category: "other" });
    load();
  }

  function startEdit(m: MemoryEntry) {
    setEditingId(m.id);
    setEditDraft({ label: m.label, content: m.content, category: m.category, pinned: m.pinned });
  }

  async function togglePinned(m: MemoryEntry) {
    await fetch("/api/memory", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: m.id, pinned: !m.pinned }),
    });
    load();
  }

  async function saveEdit(id: number) {
    await fetch("/api/memory", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...editDraft }),
    });
    setEditingId(null);
    load();
  }

  async function removeEntry(id: number) {
    await fetch(`/api/memory?id=${id}`, { method: "DELETE" });
    load();
  }

  async function clearAllMemory() {
    setClearingMemory(true);
    await fetch("/api/memory?all=true", { method: "DELETE" });
    setClearingMemory(false);
    setConfirmClearMemory(false);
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
        <p className="text-xs text-muted">Facts AIRA remembers and uses when relevant to the conversation. You control what&apos;s kept.</p>

        <div className="mt-2 flex flex-wrap gap-2">
          <input
            placeholder="Search memories…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 min-w-[8rem] rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
          />
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as MemoryCategory | "all")}
            className="rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
          >
            <option value="all">All categories</option>
            {MEMORY_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        {entries.length === 0 ? (
          <p className="mt-2 text-xs text-muted">Nothing saved yet.</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {entries.map((m) =>
              editingId === m.id ? (
                <li key={m.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-background px-3 py-1.5 text-xs">
                  <input
                    value={editDraft.label}
                    onChange={(e) => setEditDraft((d) => ({ ...d, label: e.target.value }))}
                    className="rounded border border-card-border bg-card px-1.5 py-0.5"
                  />
                  <input
                    value={editDraft.content}
                    onChange={(e) => setEditDraft((d) => ({ ...d, content: e.target.value }))}
                    className="flex-1 min-w-[8rem] rounded border border-card-border bg-card px-1.5 py-0.5"
                  />
                  <select
                    value={editDraft.category}
                    onChange={(e) => setEditDraft((d) => ({ ...d, category: e.target.value as MemoryCategory }))}
                    className="rounded border border-card-border bg-card px-1.5 py-0.5"
                  >
                    {MEMORY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <label className="flex items-center gap-1 text-[11px] text-muted">
                    <input
                      type="checkbox"
                      checked={editDraft.pinned}
                      onChange={(e) => setEditDraft((d) => ({ ...d, pinned: e.target.checked }))}
                    />
                    Pinned
                  </label>
                  <button onClick={() => saveEdit(m.id)} className="text-accent-sage hover:underline">Save</button>
                  <button onClick={() => setEditingId(null)} className="text-muted hover:underline">Cancel</button>
                </li>
              ) : (
                <li key={m.id} className="flex items-start justify-between gap-2 rounded-lg bg-background px-3 py-1.5 text-xs">
                  <div>
                    <span><strong>{m.label}:</strong> {m.content}</span>
                    <div className="mt-0.5 text-[10px] text-muted">
                      {m.category}
                      {m.source === "ai_inferred" ? " · AI-noticed" : " · you"}
                      {m.pinned ? " · pinned" : ""} · updated{" "}
                      {new Date(m.updatedAt).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button onClick={() => togglePinned(m)} className="text-muted hover:text-foreground">{m.pinned ? "Unpin" : "Pin"}</button>
                    <button onClick={() => startEdit(m)} className="text-muted hover:text-foreground">Edit</button>
                    <button onClick={() => removeEntry(m.id)} className="text-muted hover:text-red-500">Delete</button>
                  </div>
                </li>
              ),
            )}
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
          <select
            value={form.category}
            onChange={(e) => setForm((f) => ({ ...f, category: e.target.value as MemoryCategory }))}
            className="rounded-lg border border-card-border bg-background px-2 py-1 text-xs"
          >
            {MEMORY_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <button type="submit" className="rounded-lg border border-card-border px-3 py-1 text-xs hover:bg-background">Add</button>
        </form>

        {entries.length > 0 && (
          !confirmClearMemory ? (
            <button
              onClick={() => setConfirmClearMemory(true)}
              className="mt-2 text-[11px] text-muted hover:text-red-500"
            >
              Clear all memories
            </button>
          ) : (
            <div className="mt-2 flex items-center gap-2 text-xs">
              <span>Delete every saved memory? This can&apos;t be undone.</span>
              <button disabled={clearingMemory} onClick={clearAllMemory} className="rounded-lg bg-red-500 px-2 py-1 text-white">
                {clearingMemory ? "Clearing…" : "Yes, clear all"}
              </button>
              <button onClick={() => setConfirmClearMemory(false)} className="rounded-lg border border-card-border px-2 py-1">Cancel</button>
            </div>
          )
        )}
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

function WhatsAppLinkOut({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex items-center justify-between border-t border-card-border pt-4">
      <div>
        <p className="text-sm">WhatsApp reminders</p>
        <p className="text-xs text-muted">Connection, guided setup and reminders now live on their own page.</p>
      </div>
      {onNavigate && (
        <button onClick={onNavigate} className="shrink-0 rounded-lg border border-card-border px-3 py-1.5 text-xs hover:bg-background">
          Open
        </button>
      )}
    </div>
  );
}

const EXPLANATION_STYLE_OPTIONS = [
  { value: "simple", label: "Simple" },
  { value: "balanced", label: "Balanced" },
  { value: "detailed", label: "Detailed" },
];

const RESPONSE_LENGTH_OPTIONS = [
  { value: "short", label: "Short" },
  { value: "medium", label: "Medium" },
  { value: "long", label: "Long" },
];

const PREFERRED_LANGUAGE_OPTIONS = [
  { value: "auto", label: "Match my message" },
  { value: "English", label: "English" },
  { value: "Tamil", label: "Tamil" },
  { value: "Hindi", label: "Hindi" },
  { value: "Spanish", label: "Spanish" },
  { value: "French", label: "French" },
];

// Intl.supportedValuesOf isn't in every runtime (older Safari) — a short,
// curated fallback keeps the control usable there instead of showing nothing.
const FALLBACK_TIMEZONES = ["UTC", "Asia/Kolkata", "Asia/Colombo", "Asia/Dubai", "Asia/Singapore", "Europe/London", "America/New_York", "America/Los_Angeles", "Australia/Sydney"];
const TIMEZONE_OPTIONS: string[] =
  typeof Intl !== "undefined" && "supportedValuesOf" in Intl
    ? (Intl as unknown as { supportedValuesOf: (key: string) => string[] }).supportedValuesOf("timeZone")
    : FALLBACK_TIMEZONES;

function PersonalisationSection() {
  const { settings, update } = useSettings();
  const [learningDraft, setLearningDraft] = useState(settings.learningPreference ?? "");
  const [prioritiesDraft, setPrioritiesDraft] = useState(settings.currentPriorities ?? "");

  useEffect(() => {
    setLearningDraft(settings.learningPreference ?? "");
  }, [settings.learningPreference]);

  useEffect(() => {
    setPrioritiesDraft(settings.currentPriorities ?? "");
  }, [settings.currentPriorities]);

  return (
    <div className="space-y-3 border-t border-card-border pt-4">
      <div>
        <p className="text-sm">Personalisation</p>
        <p className="text-xs text-muted">These are defaults AIRA follows — you can always ask for something different in the moment.</p>
      </div>

      <div className="space-y-1.5">
        <p className="text-xs text-muted">Explanation style</p>
        <div className="grid grid-cols-3 gap-2">
          {EXPLANATION_STYLE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => update({ explanationStyle: opt.value as Settings["explanationStyle"] })}
              className={`rounded-lg border px-2 py-1.5 text-sm transition-colors ${
                settings.explanationStyle === opt.value
                  ? "border-accent-sage bg-gradient-to-br from-accent-sage to-accent-lavender text-white"
                  : "border-card-border text-muted hover:text-foreground"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-xs text-muted">Response length</p>
        <div className="grid grid-cols-3 gap-2">
          {RESPONSE_LENGTH_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => update({ responseLength: opt.value as Settings["responseLength"] })}
              className={`rounded-lg border px-2 py-1.5 text-sm transition-colors ${
                settings.responseLength === opt.value
                  ? "border-accent-sage bg-gradient-to-br from-accent-sage to-accent-lavender text-white"
                  : "border-card-border text-muted hover:text-foreground"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-xs text-muted">Response language</p>
        <select
          value={settings.preferredLanguage ?? "auto"}
          onChange={(e) => update({ preferredLanguage: e.target.value === "auto" ? null : e.target.value })}
          className="w-full rounded-lg border border-card-border bg-background px-2 py-1.5 text-sm"
        >
          {PREFERRED_LANGUAGE_OPTIONS.map((l) => (
            <option key={l.value} value={l.value}>{l.label}</option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <p className="text-xs text-muted">Learning preference</p>
        <div className="flex gap-2">
          <input
            value={learningDraft}
            onChange={(e) => setLearningDraft(e.target.value)}
            maxLength={300}
            placeholder="e.g. examples first, visual, step-by-step"
            className="flex-1 rounded-lg border border-card-border bg-background px-2 py-1.5 text-sm"
          />
          <button
            onClick={() => update({ learningPreference: learningDraft.trim() || null })}
            className="rounded-lg border border-card-border px-3 py-1.5 text-xs hover:bg-background"
          >
            Save
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-xs text-muted">Current priorities</p>
        <div className="flex gap-2">
          <input
            value={prioritiesDraft}
            onChange={(e) => setPrioritiesDraft(e.target.value)}
            maxLength={300}
            placeholder="e.g. board exams in March, learning Python"
            className="flex-1 rounded-lg border border-card-border bg-background px-2 py-1.5 text-sm"
          />
          <button
            onClick={() => update({ currentPriorities: prioritiesDraft.trim() || null })}
            className="rounded-lg border border-card-border px-3 py-1.5 text-xs hover:bg-background"
          >
            Save
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-xs text-muted">Timezone (used for your daily streak)</p>
        <select
          value={settings.timezone ?? ""}
          onChange={(e) => update({ timezone: e.target.value || null })}
          className="w-full rounded-lg border border-card-border bg-background px-2 py-1.5 text-sm"
        >
          <option value="">Use this device&apos;s default</option>
          {TIMEZONE_OPTIONS.map((tz) => (
            <option key={tz} value={tz}>{tz}</option>
          ))}
        </select>
      </div>
    </div>
  );
}

const THEME_OPTIONS: { value: ThemeChoice; label: string; bg: string; sidebar: string }[] = [
  { value: "system", label: "Lavender Nebula", bg: "linear-gradient(135deg, #F8F6FC 50%, #171329 50%)", sidebar: "#171329" },
  { value: "light", label: "Lavender Dream", bg: "#F8F6FC", sidebar: "#171329" },
  { value: "dark", label: "Twilight Nebula", bg: "#171329", sidebar: "#171329" },
];

const ACCENT_OPTIONS: { value: AccentChoice; label: string; swatch: string }[] = [
  { value: "lavender", label: "Lavender (default)", swatch: "linear-gradient(135deg, #514078, #8c6e82)" },
  { value: "periwinkle", label: "Periwinkle", swatch: "linear-gradient(135deg, #4a5aa0, #6e7fbf)" },
  { value: "mauve", label: "Dusty mauve", swatch: "linear-gradient(135deg, #6b4a5f, #8c6e82)" },
  { value: "champagne", label: "Champagne", swatch: "linear-gradient(135deg, #a6824f, #cbb088)" },
];

const BACKDROP_OPTIONS: { value: NonNullable<Settings["galaxyIntensity"]>; label: string }[] = [
  { value: "off", label: "Off" },
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

const ANIMATION_OPTIONS: { value: Settings["animationIntensity"]; label: string }[] = [
  { value: "off", label: "Off" },
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

const MANUAL_THEME_OPTIONS: { value: string; label: string }[] = [
  { value: "auto", label: "Auto" },
  ...SEASONAL_THEME_IDS.map((id) => ({ value: id, label: id === "default" ? "None" : SEASONAL_THEME_CONFIG[id].label })),
];

const FESTIVAL_REGION_OPTIONS: { value: "everywhere" | "global"; label: string }[] = [
  { value: "everywhere", label: "Everywhere" },
  { value: "global", label: "Global only" },
];

const LANGUAGES = [
  { code: "en-US", label: "English (US)" },
  { code: "en-GB", label: "English (UK)" },
  { code: "en-IN", label: "English (India)" },
  { code: "ta-IN", label: "Tamil" },
  { code: "hi-IN", label: "Hindi" },
  { code: "es-ES", label: "Spanish" },
  { code: "fr-FR", label: "French" },
];

export default function SettingsPanel({ onOpenWhatsApp }: { onOpenWhatsApp?: () => void }) {
  const { settings, update } = useSettings();
  const tts = useSpeechSynthesis();
  const [stt, setStt] = useState(false);
  const [ttsSupported, setTtsSupported] = useState(false);
  const [nameDraft, setNameDraft] = useState(settings.userName ?? "");
  const [helpWithDraft, setHelpWithDraft] = useState(settings.helpWith ?? "");

  useEffect(() => {
    setStt(isSpeechRecognitionSupported());
    setTtsSupported(isSpeechSynthesisSupported());
  }, []);

  useEffect(() => {
    setNameDraft(settings.userName ?? "");
  }, [settings.userName]);

  useEffect(() => {
    setHelpWithDraft(settings.helpWith ?? "");
  }, [settings.helpWith]);

  function restoreDefaults() {
    update({
      theme: "system",
      accentColor: null,
      galaxyIntensity: "medium",
      seasonalModeEnabled: true,
      festivalDecorationsEnabled: true,
      animationIntensity: "medium",
      manualSeasonalTheme: null,
      festivalRegion: null,
      momentsEnabled: true,
      celebrationSoundEnabled: false,
    });
    setTheme("system");
    setAccent(null);
  }

  const CONTEXT_OPTIONS = [
    { value: "student", label: "Student" },
    { value: "professional", label: "Professional" },
    { value: "personal", label: "Personal life" },
    { value: "other", label: "Something else" },
  ];

  return (
    <div className="space-y-5 rounded-2xl border border-card-border bg-card p-5">
      <AccountSection />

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

      <div className="space-y-2 border-t border-card-border pt-4">
        <p className="text-sm">About you</p>
        <div className="grid grid-cols-2 gap-2">
          {CONTEXT_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => update({ userContext: opt.value })}
              className={`rounded-lg border px-2 py-1.5 text-sm transition-colors ${
                settings.userContext === opt.value
                  ? "border-accent-sage bg-gradient-to-br from-accent-sage to-accent-lavender text-white"
                  : "border-card-border text-muted hover:text-foreground"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            value={helpWithDraft}
            onChange={(e) => setHelpWithDraft(e.target.value)}
            maxLength={300}
            placeholder="What do you want AIRA's help with?"
            className="flex-1 rounded-lg border border-card-border bg-background px-2 py-1.5 text-sm"
          />
          <button
            onClick={() => update({ helpWith: helpWithDraft.trim() || null })}
            className="rounded-lg border border-card-border px-3 py-1.5 text-xs hover:bg-background"
          >
            Save
          </button>
        </div>
      </div>

      <PersonalisationSection />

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

      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm">Real-time Voice Mode (beta)</p>
          <p className="text-xs text-muted">
            Continuous, interruptible voice conversation. Uses a different AI connection with usage limits we
            haven&apos;t fully confirmed yet — off by default. Speech speed/volume below don&apos;t apply to this mode.
          </p>
        </div>
        <Toggle checked={settings.realtimeVoiceEnabled} onChange={(v) => update({ realtimeVoiceEnabled: v })} />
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

      <div className="space-y-2.5">
        <p className="text-sm">Daily Briefing sections</p>
        <p className="text-xs text-muted">Choose what shows in your Today&apos;s Briefing on the dashboard. Leave all checked to show everything.</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(["tasks", "deadlines", "goals", "projects", "knowledge", "weather", "recommendation"] as const).map((key) => {
            const enabled = !settings.briefingSections || settings.briefingSections.split(",").includes(key);
            return (
              <label key={key} className="flex items-center gap-1.5 text-xs capitalize">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => {
                    const all = ["tasks", "deadlines", "goals", "projects", "knowledge", "weather", "recommendation"];
                    const current = settings.briefingSections ? settings.briefingSections.split(",") : all;
                    const next = e.target.checked ? [...new Set([...current, key])] : current.filter((k) => k !== key);
                    update({ briefingSections: next.length === all.length ? null : next.join(",") });
                  }}
                />
                {key}
              </label>
            );
          })}
        </div>
      </div>

      <div className="space-y-4 border-t border-card-border pt-4">
        <div>
          <p className="text-sm">Theme Studio</p>
          <p className="text-xs text-muted">Lavender Nebula is AIRA&apos;s identity — Lavender Dream by day, Twilight Nebula by night. Tune it below.</p>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs text-muted">Appearance</p>
          <div className="grid grid-cols-3 gap-2.5">
            {THEME_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => {
                  update({ theme: opt.value });
                  setTheme(opt.value);
                }}
                className={`rounded-[10px] border p-2 text-center transition-colors ${
                  settings.theme === opt.value ? "border-accent-sage bg-light-sage" : "border-card-border hover:bg-background"
                }`}
              >
                <span className="flex h-10 w-full overflow-hidden rounded-md border border-card-border">
                  <span className="w-1/3" style={{ background: opt.sidebar }} />
                  <span className="flex-1" style={{ background: opt.bg }} />
                </span>
                <span className="mt-1.5 block text-xs font-medium text-foreground">{opt.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs text-muted">Accent</p>
          <div className="grid grid-cols-4 gap-2">
            {ACCENT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => {
                  update({ accentColor: opt.value });
                  setAccent(opt.value);
                }}
                title={opt.label}
                className={`flex flex-col items-center gap-1.5 rounded-[10px] border p-2 transition-colors ${
                  (settings.accentColor ?? "lavender") === opt.value ? "border-accent-sage bg-light-sage" : "border-card-border hover:bg-background"
                }`}
              >
                <span className="h-7 w-full rounded-md" style={{ background: opt.swatch }} />
                <span className="block text-center text-[10px] leading-tight text-foreground">{opt.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs text-muted">Background intensity (nebula backdrop)</p>
          <div className="grid grid-cols-4 gap-2">
            {BACKDROP_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => update({ galaxyIntensity: opt.value })}
                className={`rounded-lg border px-2 py-1.5 text-xs transition-colors ${
                  settings.galaxyIntensity === opt.value
                    ? "border-accent-sage bg-gradient-to-br from-accent-sage to-accent-lavender text-white"
                    : "border-card-border text-muted hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-4 border-t border-card-border pt-4">
        <div>
          <p className="text-sm">Seasonal Atmosphere</p>
          <p className="text-xs text-muted">AIRA&apos;s backdrop shifts with the calendar — winter and Christmas in December, Diwali, Pongal, and the seasons between — always layered on Lavender Nebula, never replacing it.</p>
        </div>

        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm">Automatic seasonal mode</p>
            <p className="text-xs text-muted">Let the backdrop follow today&apos;s date.</p>
          </div>
          <Toggle checked={settings.seasonalModeEnabled} onChange={(v) => update({ seasonalModeEnabled: v })} />
        </div>

        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm">Festival decorations</p>
            <p className="text-xs text-muted">Christmas, Diwali, Pongal, and New Year accents around festival dates.</p>
          </div>
          <Toggle checked={settings.festivalDecorationsEnabled} onChange={(v) => update({ festivalDecorationsEnabled: v })} />
        </div>

        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm">AIRA Moments</p>
            <p className="text-xs text-muted">A festive logo touch, an interactive surprise, and a seasonal greeting for Christmas, Diwali, and Pongal.</p>
          </div>
          <Toggle checked={settings.momentsEnabled} onChange={(v) => update({ momentsEnabled: v })} />
        </div>

        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm">Sound effects</p>
            <p className="text-xs text-muted">A soft chime when you interact with an AIRA Moment. Off by default — never plays on its own.</p>
          </div>
          <Toggle checked={settings.celebrationSoundEnabled} onChange={(v) => update({ celebrationSoundEnabled: v })} />
        </div>

        <div className="space-y-1.5">
          <p className="text-sm">Your birthday</p>
          <p className="text-xs text-muted">
            Optional — only the month and day are saved, never the year. AIRA will wish you well on that date each
            year, alongside whatever festival is already happening.
          </p>
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={settings.birthday ? `2000-${settings.birthday}` : ""}
              onChange={(e) => {
                const v = e.target.value; // "YYYY-MM-DD" or ""
                update({ birthday: v ? v.slice(5) : null });
              }}
              className="rounded-lg border border-card-border bg-background px-2 py-1.5 text-sm"
            />
            {settings.birthday && (
              <button
                type="button"
                onClick={() => update({ birthday: null })}
                className="rounded-lg border border-card-border px-3 py-1.5 text-xs text-muted hover:bg-background hover:text-foreground"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent("aira-preview-birthday"))}
              className="rounded-lg border border-card-border px-3 py-1.5 text-xs text-muted hover:bg-background hover:text-foreground"
            >
              Preview birthday celebration
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs text-muted">Animation intensity</p>
          <div className="grid grid-cols-4 gap-2">
            {ANIMATION_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => update({ animationIntensity: opt.value })}
                className={`rounded-lg border px-2 py-1.5 text-xs transition-colors ${
                  settings.animationIntensity === opt.value
                    ? "border-accent-sage bg-gradient-to-br from-accent-sage to-accent-lavender text-white"
                    : "border-card-border text-muted hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs text-muted">Manual theme — overrides automatic detection; the backdrop behind this panel updates live as you pick</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {MANUAL_THEME_OPTIONS.map((opt) => {
              const active = (settings.manualSeasonalTheme ?? "auto") === opt.value;
              return (
                <button
                  key={opt.value}
                  onClick={() => update({ manualSeasonalTheme: opt.value === "auto" ? null : opt.value })}
                  className={`rounded-lg border px-2 py-1.5 text-xs transition-colors ${
                    active ? "border-accent-sage bg-gradient-to-br from-accent-sage to-accent-lavender text-white" : "border-card-border text-muted hover:text-foreground"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs text-muted">Festival region</p>
          <div className="grid grid-cols-2 gap-2">
            {FESTIVAL_REGION_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => update({ festivalRegion: opt.value === "everywhere" ? null : opt.value })}
                className={`rounded-lg border px-2 py-1.5 text-xs transition-colors ${
                  (settings.festivalRegion ?? "everywhere") === opt.value
                    ? "border-accent-sage bg-gradient-to-br from-accent-sage to-accent-lavender text-white"
                    : "border-card-border text-muted hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <button onClick={restoreDefaults} className="rounded-lg border border-card-border px-3 py-1.5 text-xs text-muted hover:bg-background hover:text-foreground">
          Restore default appearance
        </button>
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
      <WhatsAppLinkOut onNavigate={onOpenWhatsApp} />

      <div className="border-t border-card-border pt-4">
        <p className="text-sm">AI model</p>
        <p className="mt-1 text-xs text-muted">Running fully locally via Ollama — no data leaves this machine, no API costs.</p>
      </div>
    </div>
  );
}
