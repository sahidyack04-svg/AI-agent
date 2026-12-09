import { IntelligencePanel } from "./DashboardCard";

type FullSubject = { id: number; name: string; chapters: { status: string }[] };
type WeaknessNode = { status: "weak" | "strong" | "insufficient_data" };

function GraduationCapIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
      <path d="M2 9.5 12 5l10 4.5-10 4.5-10-4.5Z" strokeLinejoin="round" />
      <path d="M6 11.5V17c0 1.1 2.69 2.5 6 2.5s6-1.4 6-2.5v-5.5" strokeLinecap="round" />
      <path d="M22 9.5V15" strokeLinecap="round" />
    </svg>
  );
}

export default function AcademicPreviewPanel({
  subjects,
  weakness,
  onOpen,
}: {
  subjects: FullSubject[];
  weakness: WeaknessNode[];
  onOpen: () => void;
}) {
  const weak = weakness.filter((w) => w.status === "weak").length;
  const strong = weakness.filter((w) => w.status === "strong").length;
  const hasSubjects = subjects.length > 0;

  return (
    <IntelligencePanel
      icon={<GraduationCapIcon />}
      title="Academic Intelligence"
      description="Learning progress and topic mastery from real assessment data."
      footer={
        <button
          onClick={onOpen}
          className="w-full rounded-full border border-card-border bg-background px-3 py-1.5 text-xs font-medium text-text-body hover:text-foreground"
        >
          View Academic Intelligence
        </button>
      }
    >
      {!hasSubjects ? (
        <p className="text-sm text-text-secondary">No subjects yet — upload a syllabus to see progress here.</p>
      ) : (
        <div className="space-y-3">
          {subjects.slice(0, 3).map((s) => {
            const total = s.chapters.length;
            const done = s.chapters.filter((c) => c.status === "completed").length;
            const pct = total === 0 ? 0 : Math.round((done / total) * 100);
            return (
              <div key={s.id} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="truncate text-text-body">{s.name}</span>
                  <span className="text-text-muted">{pct}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-light-sage">
                  <div className="h-full rounded-full bg-accent-sage" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
          <p className="text-[11px] text-text-muted">
            {weak + strong === 0 ? "Take a diagnostic to see topic mastery." : `${strong} strong · ${weak} need revision`}
          </p>
        </div>
      )}
    </IntelligencePanel>
  );
}
