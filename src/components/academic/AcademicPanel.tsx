"use client";

import { useState } from "react";
import { useSettings } from "@/hooks/useSettings";
import AcademicOnboarding from "./AcademicOnboarding";
import OverviewTab from "./OverviewTab";
import SchoolTab from "./SchoolTab";
import ProfileTab from "./ProfileTab";
import TermsTab from "./TermsTab";
import SubjectsTab from "./SubjectsTab";
import PreviousResultsTab from "./PreviousResultsTab";
import AssessmentTab from "./AssessmentTab";
import WeaknessTab from "./WeaknessTab";
import MasteryTab from "./MasteryTab";
import MistakesTab from "./MistakesTab";
import ImprovementPlanTab from "./ImprovementPlanTab";
import ProgressTab from "./ProgressTab";
import ExportTab from "./ExportTab";
import AcademicReportTab from "./AcademicReportTab";

type Tab =
  | "overview"
  | "school"
  | "profile"
  | "terms"
  | "subjects"
  | "results"
  | "diagnostic"
  | "practice"
  | "weakness"
  | "mastery"
  | "mistakes"
  | "plan"
  | "dashboard"
  | "weeklyReports"
  | "monthlyReports"
  | "export";

const TABS: { id: Tab; label: string; ready: boolean }[] = [
  { id: "overview", label: "Overview", ready: true },
  { id: "school", label: "School Information", ready: true },
  { id: "profile", label: "Academic Information", ready: true },
  { id: "terms", label: "Academic Year & Terms", ready: true },
  { id: "subjects", label: "Subjects, Chapters & Topics", ready: true },
  { id: "results", label: "Previous Results", ready: true },
  { id: "diagnostic", label: "Diagnostic Assessment", ready: true },
  { id: "practice", label: "Practice Centre", ready: true },
  { id: "weakness", label: "Weakness Analysis", ready: true },
  { id: "mastery", label: "Topic Mastery", ready: true },
  { id: "mistakes", label: "Mistake Notebook", ready: true },
  { id: "plan", label: "Improvement Plan", ready: true },
  { id: "dashboard", label: "Progress Over Time", ready: true },
  { id: "weeklyReports", label: "Weekly Reports", ready: true },
  { id: "monthlyReports", label: "Monthly Reports", ready: true },
  { id: "export", label: "Backup & Export", ready: true },
];

export default function AcademicPanel() {
  const { settings, loaded } = useSettings();
  const [tab, setTab] = useState<Tab>("overview");

  if (!loaded) {
    return <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading academic profile…</div>;
  }

  if (!settings.academicOnboarded) {
    return <AcademicOnboarding onComplete={() => {}} />;
  }

  return (
    <div className="space-y-4">
      <nav className="flex gap-2 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition-colors ${
              tab === t.id ? "bg-gradient-to-br from-accent-sage to-accent-lavender text-white" : "text-muted hover:bg-card hover:text-foreground"
            }`}
          >
            {t.label}
            {!t.ready && tab !== t.id && <span className="rounded-full bg-background px-1.5 py-0.5 text-[9px] text-muted">soon</span>}
          </button>
        ))}
      </nav>

      {tab === "overview" && <OverviewTab />}
      {tab === "school" && <SchoolTab />}
      {tab === "profile" && <ProfileTab />}
      {tab === "terms" && <TermsTab />}
      {tab === "subjects" && <SubjectsTab />}
      {tab === "results" && <PreviousResultsTab />}
      {tab === "diagnostic" && <AssessmentTab defaultKind="diagnostic" />}
      {tab === "practice" && <AssessmentTab defaultKind="practice" />}
      {tab === "weakness" && <WeaknessTab />}
      {tab === "mastery" && <MasteryTab />}
      {tab === "mistakes" && <MistakesTab />}
      {tab === "plan" && <ImprovementPlanTab />}
      {tab === "export" && <ExportTab />}
      {tab === "dashboard" && <ProgressTab />}
      {tab === "weeklyReports" && <AcademicReportTab period="week" />}
      {tab === "monthlyReports" && <AcademicReportTab period="month" />}
    </div>
  );
}
