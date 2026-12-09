import { IntelligencePanel } from "./DashboardCard";

type Topic = { status: string };
type Chapter = { status: string; topics?: Topic[] };
type Subject = { id: number; name: string; chapters: Chapter[] };

function LayersIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
      <path d="M12 3 3 8l9 5 9-5-9-5Z" strokeLinejoin="round" />
      <path d="M3 13l9 5 9-5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function SyllabusPreviewPanel({
  subjects,
  onOpen,
}: {
  subjects: Subject[];
  onOpen: () => void;
}) {
  const subjectCount = subjects.length;
  const chapters = subjects.flatMap((s) => s.chapters);
  const totalChapters = chapters.length;
  const completedChapters = chapters.filter((c) => c.status === "completed").length;
  const topics = chapters.flatMap((c) => c.topics ?? []);
  const totalTopics = topics.length;
  const completedTopics = topics.filter((t) => t.status === "completed").length;
  const chapterPct = totalChapters === 0 ? 0 : Math.round((completedChapters / totalChapters) * 100);

  return (
    <IntelligencePanel
      icon={<LayersIcon />}
      title="Syllabus Intelligence"
      description="Subjects, chapters and topics extracted from your syllabus."
      footer={
        <button
          onClick={onOpen}
          className="w-full rounded-full border border-card-border bg-background px-3 py-1.5 text-xs font-medium text-text-body hover:text-foreground"
        >
          Open Syllabus Intelligence
        </button>
      }
    >
      {subjectCount === 0 ? (
        <p className="text-sm text-text-secondary">
          No syllabus uploaded yet. Upload one to see subjects, chapters and completion here.
        </p>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-secondary">
            <span>
              <strong className="text-foreground">{subjectCount}</strong> subject{subjectCount === 1 ? "" : "s"}
            </span>
            <span>
              <strong className="text-foreground">{totalChapters}</strong> chapter{totalChapters === 1 ? "" : "s"}
            </span>
            {totalTopics > 0 && (
              <span>
                <strong className="text-foreground">{totalTopics}</strong> topic{totalTopics === 1 ? "" : "s"}
              </span>
            )}
          </div>
          <div>
            <div className="flex items-center justify-between text-[11px] text-text-secondary">
              <span>Chapters completed</span>
              <span>{chapterPct}%</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-light-sage">
              <div className="h-full rounded-full bg-accent-sage" style={{ width: `${chapterPct}%` }} />
            </div>
          </div>
          {totalTopics > 0 && (
            <p className="text-[11px] text-text-muted">
              {completedTopics} of {totalTopics} topics completed
            </p>
          )}
        </div>
      )}
    </IntelligencePanel>
  );
}
