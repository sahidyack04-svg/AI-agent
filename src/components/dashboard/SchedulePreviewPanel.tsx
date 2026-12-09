import FloatingPanel from "./FloatingPanel";

type TimetableEntry = { id: number; startTime: string; endTime: string; label: string };

const SWATCHES = ["bg-pale-lavender", "bg-pale-sage", "bg-pale-gold"];

export default function SchedulePreviewPanel({
  todayEntries,
  onOpen,
}: {
  todayEntries: TimetableEntry[];
  onOpen: () => void;
}) {
  return (
    <FloatingPanel pill="Smart Schedule" tone="gold">
      {todayEntries.length === 0 ? (
        <p className="text-xs text-text-secondary">Nothing scheduled today.</p>
      ) : (
        <div className="space-y-1.5">
          {todayEntries.slice(0, 3).map((e, i) => (
            <div key={e.id} className={`flex items-center justify-between rounded-[8px] px-2.5 py-1.5 text-[11px] ${SWATCHES[i % SWATCHES.length]}`}>
              <span className="truncate font-medium text-foreground">{e.label}</span>
              <span className="shrink-0 text-text-secondary">{e.startTime}</span>
            </div>
          ))}
        </div>
      )}
      <button
        onClick={onOpen}
        className="mt-3 w-full rounded-full border border-card-border bg-background px-3 py-1.5 text-xs font-medium text-text-body hover:text-foreground"
      >
        Open Smart Schedule
      </button>
    </FloatingPanel>
  );
}
