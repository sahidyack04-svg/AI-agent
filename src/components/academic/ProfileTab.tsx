"use client";

import { useEffect, useState } from "react";
import { useSettings } from "@/hooks/useSettings";

const CURRICULA = ["Cambridge IGCSE", "CBSE", "ICSE", "State Board", "Other"];

export default function ProfileTab() {
  const { settings, loaded, update } = useSettings();
  const [form, setForm] = useState({
    grade: "",
    curriculum: "",
    examSystem: "",
    academicYear: "",
    targetExam: "",
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!loaded) return;
    setForm({
      grade: settings.grade ?? "",
      curriculum: settings.curriculum ?? "",
      examSystem: settings.examSystem ?? "",
      academicYear: settings.academicYear ?? "",
      targetExam: settings.targetExam ?? "",
    });
  }, [loaded, settings.grade, settings.curriculum, settings.examSystem, settings.academicYear, settings.targetExam]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    await update(form);
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  if (!loaded) return <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading profile…</div>;

  return (
    <form onSubmit={save} className="space-y-4 rounded-2xl border border-card-border bg-card p-5">
      <h2 className="text-sm font-medium">My Academic Profile</h2>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs text-muted">
          Standard / grade
          <input
            value={form.grade}
            onChange={(e) => setForm((f) => ({ ...f, grade: e.target.value }))}
            placeholder="e.g. Grade 10"
            className="w-full rounded-lg border border-card-border bg-background px-3 py-1.5 text-sm text-foreground"
          />
        </label>

        <label className="space-y-1 text-xs text-muted">
          Curriculum / board
          <input
            list="curricula"
            value={form.curriculum}
            onChange={(e) => setForm((f) => ({ ...f, curriculum: e.target.value }))}
            placeholder="e.g. CBSE"
            className="w-full rounded-lg border border-card-border bg-background px-3 py-1.5 text-sm text-foreground"
          />
          <datalist id="curricula">
            {CURRICULA.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>

        <label className="space-y-1 text-xs text-muted">
          School / examination system
          <input
            value={form.examSystem}
            onChange={(e) => setForm((f) => ({ ...f, examSystem: e.target.value }))}
            placeholder="e.g. school-based + board exams"
            className="w-full rounded-lg border border-card-border bg-background px-3 py-1.5 text-sm text-foreground"
          />
        </label>

        <label className="space-y-1 text-xs text-muted">
          Academic year
          <input
            value={form.academicYear}
            onChange={(e) => setForm((f) => ({ ...f, academicYear: e.target.value }))}
            placeholder="e.g. 2026-2027"
            className="w-full rounded-lg border border-card-border bg-background px-3 py-1.5 text-sm text-foreground"
          />
        </label>

        <label className="space-y-1 text-xs text-muted sm:col-span-2">
          Examination you&apos;re preparing for
          <input
            value={form.targetExam}
            onChange={(e) => setForm((f) => ({ ...f, targetExam: e.target.value }))}
            placeholder="e.g. Final term exam, board exam"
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
