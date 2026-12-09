import DashboardCard, { LinkOut } from "./DashboardCard";
import { relativeDayLabel } from "@/lib/relativeDay";

type Reminder = { id: number; text: string; dueAt: string; done: boolean };

export default function TodaysRemindersCard({ reminders, onOpen }: { reminders: Reminder[]; onOpen: () => void }) {
  const pending = reminders
    .filter((r) => !r.done)
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime())
    .slice(0, 5);

  return (
    <DashboardCard title="Today's Reminders" action={<LinkOut onClick={onOpen}>View all</LinkOut>}>
      {pending.length === 0 ? (
        <p className="text-sm text-text-secondary">Nothing pending — you&apos;re all caught up.</p>
      ) : (
        <ul className="space-y-2">
          {pending.map((r) => {
            const due = new Date(r.dueAt);
            const relative = relativeDayLabel(due);
            const overdue = relative === "Overdue";
            const time = due.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
            return (
              <li key={r.id} className="flex items-center justify-between gap-3 rounded-[10px] bg-background px-3 py-2 text-sm">
                <span className="truncate text-text-body">{r.text}</span>
                <span className={`shrink-0 text-xs ${overdue ? "font-medium text-muted-purple" : "text-text-muted"}`}>
                  {relative} · {time}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </DashboardCard>
  );
}
