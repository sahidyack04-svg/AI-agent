"use client";

import { useEffect, useState } from "react";
import { useSettings } from "@/hooks/useSettings";

export default function SchoolTab() {
  const { settings, loaded, update } = useSettings();
  const [form, setForm] = useState({
    schoolName: "",
    schoolLocation: "",
    schoolWebsite: "",
    schoolWorkingDays: "",
    schoolCalendarNotes: "",
    schoolExamScheduleNotes: "",
    mediumOfInstruction: "",
    classSection: "",
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!loaded) return;
    setForm({
      schoolName: settings.schoolName ?? "",
      schoolLocation: settings.schoolLocation ?? "",
      schoolWebsite: settings.schoolWebsite ?? "",
      schoolWorkingDays: settings.schoolWorkingDays ?? "",
      schoolCalendarNotes: settings.schoolCalendarNotes ?? "",
      schoolExamScheduleNotes: settings.schoolExamScheduleNotes ?? "",
      mediumOfInstruction: settings.mediumOfInstruction ?? "",
      classSection: settings.classSection ?? "",
    });
  }, [loaded, settings]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    await update(form);
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  if (!loaded) return <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading school info…</div>;

  return (
    <form onSubmit={save} className="space-y-4 rounded-2xl border border-card-border bg-card p-5">
      <h2 className="text-sm font-medium">School Information</h2>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs text-muted">
          School name
          <input
            value={form.schoolName}
            onChange={(e) => setForm((f) => ({ ...f, schoolName: e.target.value }))}
            className="w-full rounded-lg border border-card-border bg-background px-3 py-1.5 text-sm text-foreground"
          />
        </label>
        <label className="space-y-1 text-xs text-muted">
          School location
          <input
            value={form.schoolLocation}
            onChange={(e) => setForm((f) => ({ ...f, schoolLocation: e.target.value }))}
            className="w-full rounded-lg border border-card-border bg-background px-3 py-1.5 text-sm text-foreground"
          />
        </label>
        <label className="space-y-1 text-xs text-muted">
          School website (optional)
          <input
            value={form.schoolWebsite}
            onChange={(e) => setForm((f) => ({ ...f, schoolWebsite: e.target.value }))}
            placeholder="https://…"
            className="w-full rounded-lg border border-card-border bg-background px-3 py-1.5 text-sm text-foreground"
          />
        </label>
        <label className="space-y-1 text-xs text-muted">
          School working days
          <input
            value={form.schoolWorkingDays}
            onChange={(e) => setForm((f) => ({ ...f, schoolWorkingDays: e.target.value }))}
            placeholder="e.g. Monday-Friday"
            className="w-full rounded-lg border border-card-border bg-background px-3 py-1.5 text-sm text-foreground"
          />
        </label>
        <label className="space-y-1 text-xs text-muted">
          Medium of instruction
          <input
            value={form.mediumOfInstruction}
            onChange={(e) => setForm((f) => ({ ...f, mediumOfInstruction: e.target.value }))}
            placeholder="e.g. English"
            className="w-full rounded-lg border border-card-border bg-background px-3 py-1.5 text-sm text-foreground"
          />
        </label>
        <label className="space-y-1 text-xs text-muted">
          Class / section (optional)
          <input
            value={form.classSection}
            onChange={(e) => setForm((f) => ({ ...f, classSection: e.target.value }))}
            placeholder="e.g. 10-B"
            className="w-full rounded-lg border border-card-border bg-background px-3 py-1.5 text-sm text-foreground"
          />
        </label>
        <label className="space-y-1 text-xs text-muted sm:col-span-2">
          School calendar details (optional)
          <textarea
            value={form.schoolCalendarNotes}
            onChange={(e) => setForm((f) => ({ ...f, schoolCalendarNotes: e.target.value }))}
            rows={2}
            className="w-full rounded-lg border border-card-border bg-background px-3 py-1.5 text-sm text-foreground"
          />
        </label>
        <label className="space-y-1 text-xs text-muted sm:col-span-2">
          School examination schedule (optional)
          <textarea
            value={form.schoolExamScheduleNotes}
            onChange={(e) => setForm((f) => ({ ...f, schoolExamScheduleNotes: e.target.value }))}
            rows={2}
            className="w-full rounded-lg border border-card-border bg-background px-3 py-1.5 text-sm text-foreground"
          />
        </label>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-gradient-to-br from-accent-sage to-accent-lavender px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save"}
        </button>
        {saved && <span className="text-xs text-muted">Saved.</span>}
      </div>
    </form>
  );
}
