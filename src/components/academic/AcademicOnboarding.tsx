"use client";

import { useState } from "react";
import { useSettings } from "@/hooks/useSettings";
import SyllabusTab from "./SyllabusTab";
import SubjectsTab from "./SubjectsTab";

type Step = "education" | "syllabus" | "subjects" | "goals";
const STEPS: { id: Step; label: string }[] = [
  { id: "education", label: "Education details" },
  { id: "syllabus", label: "Syllabus" },
  { id: "subjects", label: "Subjects" },
  { id: "goals", label: "Goals" },
];

const CURRICULA = ["Cambridge IGCSE", "CBSE", "ICSE", "State Board", "Other"];

function StepIndicator({ current }: { current: Step }) {
  const idx = STEPS.findIndex((s) => s.id === current);
  return (
    <div className="flex items-center gap-2 text-xs">
      {STEPS.map((s, i) => (
        <span key={s.id} className={`flex items-center gap-2 ${i <= idx ? "text-foreground" : "text-muted"}`}>
          <span
            className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] ${
              i <= idx ? "bg-gradient-to-br from-accent-sage to-accent-lavender text-white" : "bg-background"
            }`}
          >
            {i + 1}
          </span>
          {s.label}
          {i < STEPS.length - 1 && <span className="text-muted">→</span>}
        </span>
      ))}
    </div>
  );
}

export default function AcademicOnboarding({ onComplete }: { onComplete: () => void }) {
  const { settings, update } = useSettings();
  const initialStep = (settings.academicOnboardingStep as Step | null) ?? "education";
  const [step, setStep] = useState<Step>(initialStep);
  const [form, setForm] = useState({
    grade: settings.grade ?? "",
    curriculum: settings.curriculum ?? "",
    examSystem: settings.examSystem ?? "",
    academicYear: settings.academicYear ?? "",
  });
  const [targetExam, setTargetExam] = useState(settings.targetExam ?? "");
  const [saving, setSaving] = useState(false);

  async function goTo(next: Step) {
    setSaving(true);
    await update({ academicOnboardingStep: next });
    setSaving(false);
    setStep(next);
  }

  async function submitEducation(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    await update({ ...form, academicOnboardingStep: "syllabus" });
    setSaving(false);
    setStep("syllabus");
  }

  async function finish() {
    setSaving(true);
    await update({ targetExam, academicOnboardingStep: null, academicOnboarded: true });
    setSaving(false);
    onComplete();
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-card-border bg-card p-5">
        <h1 className="text-lg font-semibold">Let&apos;s set up your academic profile</h1>
        <p className="mt-1 text-sm text-muted">
          A few quick steps so AIRA understands your standard, syllabus, and goals. You can always come back and edit any of this later.
        </p>
        <div className="mt-4 overflow-x-auto">
          <StepIndicator current={step} />
        </div>
      </div>

      {step === "education" && (
        <form onSubmit={submitEducation} className="space-y-4 rounded-2xl border border-card-border bg-card p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs text-muted">
              What standard or grade are you studying?
              <input
                required
                value={form.grade}
                onChange={(e) => setForm((f) => ({ ...f, grade: e.target.value }))}
                placeholder="e.g. Grade 10"
                className="w-full rounded-lg border border-card-border bg-background px-3 py-1.5 text-sm text-foreground"
              />
            </label>
            <label className="space-y-1 text-xs text-muted">
              Which curriculum or board are you following?
              <input
                required
                list="curricula-onboarding"
                value={form.curriculum}
                onChange={(e) => setForm((f) => ({ ...f, curriculum: e.target.value }))}
                placeholder="e.g. CBSE"
                className="w-full rounded-lg border border-card-border bg-background px-3 py-1.5 text-sm text-foreground"
              />
              <datalist id="curricula-onboarding">
                {CURRICULA.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>
            <label className="space-y-1 text-xs text-muted">
              Which school system or examination system do you follow?
              <input
                value={form.examSystem}
                onChange={(e) => setForm((f) => ({ ...f, examSystem: e.target.value }))}
                placeholder="e.g. school-based + board exams"
                className="w-full rounded-lg border border-card-border bg-background px-3 py-1.5 text-sm text-foreground"
              />
            </label>
            <label className="space-y-1 text-xs text-muted">
              Which academic year are you currently studying?
              <input
                value={form.academicYear}
                onChange={(e) => setForm((f) => ({ ...f, academicYear: e.target.value }))}
                placeholder="e.g. 2026-2027"
                className="w-full rounded-lg border border-card-border bg-background px-3 py-1.5 text-sm text-foreground"
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={saving || !form.grade.trim() || !form.curriculum.trim()}
            className="rounded-lg bg-gradient-to-br from-accent-sage to-accent-lavender px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50"
          >
            Continue
          </button>
        </form>
      )}

      {step === "syllabus" && (
        <div className="space-y-3">
          <SyllabusTab />
          <div className="flex justify-end">
            <button
              onClick={() => goTo("subjects")}
              disabled={saving}
              className="rounded-lg bg-gradient-to-br from-accent-sage to-accent-lavender px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50"
            >
              Continue
            </button>
          </div>
        </div>
      )}

      {step === "subjects" && (
        <div className="space-y-3">
          <SubjectsTab />
          <div className="flex justify-end">
            <button
              onClick={() => goTo("goals")}
              disabled={saving}
              className="rounded-lg bg-gradient-to-br from-accent-sage to-accent-lavender px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50"
            >
              Continue
            </button>
          </div>
        </div>
      )}

      {step === "goals" && (
        <div className="space-y-4 rounded-2xl border border-card-border bg-card p-5">
          <p className="text-xs text-muted">
            You&apos;ve already set per-subject targets, difficulty and improvement priority in the Subjects step. One last thing:
          </p>
          <label className="block space-y-1 text-xs text-muted">
            Which examination are you preparing for?
            <input
              value={targetExam}
              onChange={(e) => setTargetExam(e.target.value)}
              placeholder="e.g. Final term exam"
              className="w-full rounded-lg border border-card-border bg-background px-3 py-1.5 text-sm text-foreground"
            />
          </label>
          <button
            onClick={finish}
            disabled={saving}
            className="rounded-lg bg-gradient-to-br from-accent-sage to-accent-lavender px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50"
          >
            Finish setup
          </button>
        </div>
      )}
    </div>
  );
}
