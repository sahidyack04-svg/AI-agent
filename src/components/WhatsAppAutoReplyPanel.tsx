"use client";

import { useEffect, useState } from "react";

type AutoReplyStatus = {
  connected: boolean;
  enabled: boolean;
  usage: { yearMonth: string; count: number; freeLimit: number };
};

type Contact = {
  id: number;
  phoneNumber: string;
  displayName: string | null;
  approved: boolean;
  autoReplyEnabled: boolean;
};

type InboundMessage = {
  id: number;
  contactPhone: string;
  body: string;
  status: string;
  statusNote: string | null;
  languageDetected: string | null;
  createdAt: string;
  contact: Contact | null;
  outboundMessage: { body: string; status: string; sentAt: string | null } | null;
};

type FailedOutbound = {
  id: number;
  contactPhone: string;
  body: string;
  error: string | null;
  createdAt: string;
};

const STATUS_LABELS: Record<string, { label: string; className: string }> = {
  replied: { label: "Replied", className: "text-green-600" },
  escalated: { label: "Needs your attention", className: "text-amber-600" },
  unapproved: { label: "Unapproved contact", className: "text-text-muted" },
  paused: { label: "Auto-reply paused", className: "text-text-muted" },
  error: { label: "Error", className: "text-red-500" },
  received: { label: "Processing…", className: "text-text-muted" },
};

function GlyphShield() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3Z" strokeLinejoin="round" />
    </svg>
  );
}

export default function WhatsAppAutoReplyPanel() {
  const [status, setStatus] = useState<AutoReplyStatus | null>(null);
  const [notConnected, setNotConnected] = useState(false);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [messages, setMessages] = useState<InboundMessage[]>([]);
  const [failed, setFailed] = useState<FailedOutbound[]>([]);
  const [newPhone, setNewPhone] = useState("");
  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false);
  const [toggling, setToggling] = useState(false);

  function loadStatus() {
    fetch("/api/whatsapp/auto-reply")
      .then(async (r) => {
        if (r.status === 403) {
          setNotConnected(true);
          return null;
        }
        return r.json();
      })
      .then((d) => d && setStatus(d));
  }
  function loadContacts() {
    fetch("/api/whatsapp/contacts")
      .then((r) => (r.ok ? r.json() : []))
      .then(setContacts);
  }
  function loadMessages() {
    fetch("/api/whatsapp/messages")
      .then((r) => (r.ok ? r.json() : { inbound: [], failed: [] }))
      .then((d) => {
        setMessages(d.inbound ?? []);
        setFailed(d.failed ?? []);
      });
  }

  useEffect(() => {
    loadStatus();
    loadContacts();
    loadMessages();
  }, []);

  async function toggleGlobal() {
    if (!status) return;
    setToggling(true);
    try {
      const res = await fetch("/api/whatsapp/auto-reply", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !status.enabled }),
      });
      if (res.ok) setStatus({ ...status, enabled: !status.enabled });
    } finally {
      setToggling(false);
    }
  }

  async function addContact(e: React.FormEvent) {
    e.preventDefault();
    if (!newPhone.trim()) return;
    setAdding(true);
    try {
      const res = await fetch("/api/whatsapp/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phoneNumber: newPhone.trim(), displayName: newName.trim() || undefined, approved: true }),
      });
      if (res.ok) {
        setNewPhone("");
        setNewName("");
        loadContacts();
      }
    } finally {
      setAdding(false);
    }
  }

  async function patchContact(id: number, data: Partial<Pick<Contact, "approved" | "autoReplyEnabled">>) {
    await fetch("/api/whatsapp/contacts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...data }),
    });
    loadContacts();
  }

  async function removeContact(id: number) {
    await fetch(`/api/whatsapp/contacts?id=${id}`, { method: "DELETE" });
    loadContacts();
  }

  if (notConnected) {
    return (
      <div className="rounded-[14px] border border-dashed border-card-border bg-card p-6 text-sm text-text-secondary">
        WhatsApp auto-reply isn&apos;t connected to your account. This feature is tied to one WhatsApp Business
        number, owned by a single AIRA account — this isn&apos;t it.
      </div>
    );
  }

  if (!status) return <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading…</div>;

  const usagePct = Math.min(100, Math.round((status.usage.count / status.usage.freeLimit) * 100));
  const needsAttention = messages.filter((m) => m.status === "escalated");

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-3.5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-light-sage text-deep-sage">
          <GlyphShield />
        </span>
        <div>
          <h1 className="font-serif text-2xl italic tracking-tight text-foreground">WhatsApp Auto-Reply</h1>
          <p className="mt-0.5 text-sm text-text-secondary">
            AIRA replies automatically to approved contacts only. Unknown numbers are never answered.
          </p>
        </div>
      </div>

      {/* Global control */}
      <div className="rounded-[14px] border border-card-border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${status.enabled ? "bg-green-500" : "bg-card-border"}`} />
            <span className="text-sm font-medium text-foreground">
              Auto-reply is {status.enabled ? "ON" : "paused"}
            </span>
          </div>
          <button
            onClick={toggleGlobal}
            disabled={toggling}
            className="rounded-full bg-dark-sage px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-50"
          >
            {status.enabled ? "Pause auto-reply" : "Resume auto-reply"}
          </button>
        </div>
        <div className="mt-4">
          <div className="flex items-center justify-between text-[11px] text-text-muted">
            <span>Free tier usage this month ({status.usage.yearMonth})</span>
            <span>
              {status.usage.count} / {status.usage.freeLimit}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-background">
            <div
              className={`h-full rounded-full ${usagePct >= 90 ? "bg-red-500" : "bg-dark-sage"}`}
              style={{ width: `${usagePct}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-text-muted">
            Meta&apos;s free tier covers 1,000 service messages per phone number per month. Beyond that, sends stop
            automatically rather than incurring charges without your approval.
          </p>
        </div>
      </div>

      {needsAttention.length > 0 && (
        <div className="rounded-[14px] border border-amber-300 bg-card p-5">
          <h2 className="text-sm font-medium text-amber-700">Needs your attention ({needsAttention.length})</h2>
          <div className="mt-3 space-y-2">
            {needsAttention.map((m) => (
              <div key={m.id} className="rounded-[10px] border border-card-border bg-background px-3 py-2 text-xs">
                <p className="text-text-body">
                  <span className="font-medium">{m.contact?.displayName ?? m.contactPhone}</span>: {m.body}
                </p>
                {m.statusNote && <p className="mt-1 text-amber-600">{m.statusNote}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Approved contacts */}
      <div className="rounded-[14px] border border-card-border bg-card p-6">
        <h2 className="text-sm font-medium text-foreground">Approved contacts</h2>
        <form onSubmit={addContact} className="mt-3 flex flex-wrap gap-2">
          <input
            value={newPhone}
            onChange={(e) => setNewPhone(e.target.value)}
            placeholder="+91XXXXXXXXXX"
            className="rounded-lg border border-card-border bg-background px-2.5 py-1.5 text-xs"
          />
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Name (optional)"
            className="rounded-lg border border-card-border bg-background px-2.5 py-1.5 text-xs"
          />
          <button
            type="submit"
            disabled={adding}
            className="rounded-full bg-dark-sage px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-50"
          >
            {adding ? "Adding…" : "Approve contact"}
          </button>
        </form>

        <div className="mt-4 space-y-1.5">
          {contacts.length === 0 ? (
            <p className="text-xs text-text-muted">No approved contacts yet — add one above. Unknown numbers get no automatic reply.</p>
          ) : (
            contacts.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-2 rounded-[10px] border border-card-border bg-background px-3 py-2 text-xs">
                <span className="text-text-body">
                  {c.displayName ?? "(no name)"} — {c.phoneNumber}
                </span>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => patchContact(c.id, { approved: !c.approved })}
                    className={c.approved ? "text-accent-sage hover:underline" : "text-text-muted hover:text-foreground"}
                  >
                    {c.approved ? "Approved" : "Not approved"}
                  </button>
                  <button
                    onClick={() => patchContact(c.id, { autoReplyEnabled: !c.autoReplyEnabled })}
                    className={c.autoReplyEnabled ? "text-accent-sage hover:underline" : "text-text-muted hover:text-foreground"}
                  >
                    {c.autoReplyEnabled ? "Auto-reply on" : "Auto-reply off"}
                  </button>
                  <button onClick={() => removeContact(c.id)} className="text-text-muted hover:text-red-500">
                    Remove
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Recent messages */}
      <div className="rounded-[14px] border border-card-border bg-card p-6">
        <h2 className="text-sm font-medium text-foreground">Recent incoming messages</h2>
        <div className="mt-4 space-y-1.5">
          {messages.length === 0 ? (
            <p className="text-xs text-text-muted">Nothing yet.</p>
          ) : (
            messages.map((m) => {
              const info = STATUS_LABELS[m.status] ?? { label: m.status, className: "text-text-muted" };
              return (
                <div key={m.id} className="rounded-[10px] border border-card-border bg-background px-3 py-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-text-body">
                      {m.contact?.displayName ?? m.contactPhone}: {m.body}
                    </span>
                    <span className={`shrink-0 ${info.className}`}>{info.label}</span>
                  </div>
                  {m.outboundMessage && m.outboundMessage.status === "sent" && (
                    <p className="mt-1 text-green-600">
                      ✓ Replied and sent: &quot;{m.outboundMessage.body}&quot;
                    </p>
                  )}
                  {m.outboundMessage && m.outboundMessage.status !== "sent" && (
                    <p className="mt-1 text-red-500">
                      Reply was generated but NOT delivered ({m.outboundMessage.status}).
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Failed sends */}
      {failed.length > 0 && (
        <div className="rounded-[14px] border border-card-border bg-card p-6">
          <h2 className="text-sm font-medium text-foreground">Failed sends</h2>
          <div className="mt-4 space-y-1.5">
            {failed.map((f) => (
              <div key={f.id} className="rounded-[10px] border border-card-border bg-background px-3 py-2 text-xs">
                <p className="text-text-body">To {f.contactPhone}: {f.body}</p>
                <p className="mt-1 text-red-500">{f.error}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
