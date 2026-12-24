"use client";

import { useEffect, useState } from "react";
import { useSettings } from "@/hooks/useSettings";
import { useDailyTasks } from "@/hooks/useDailyTasks";
import { describeWeatherCode } from "@/lib/weather";
import { greetingWithName } from "@/lib/greeting";
import type { Section } from "@/components/Sidebar";
import DailyQuoteCard from "@/components/DailyQuoteCard";
import DashboardCard, { LinkOut } from "@/components/dashboard/DashboardCard";
import TodaysRemindersCard from "@/components/dashboard/TodaysRemindersCard";
import DailyCheckInCard from "@/components/dashboard/DailyCheckInCard";
import TodaysFocusPanel from "@/components/dashboard/TodaysFocusPanel";
import ReadingJourneyPanel from "@/components/dashboard/ReadingJourneyPanel";
import PersonalInsightsCard from "@/components/dashboard/PersonalInsightsCard";
import ConnectionsPanel from "@/components/dashboard/ConnectionsPanel";
import ProjectsOverviewPanel from "@/components/dashboard/ProjectsOverviewPanel";
import KnowledgeOverviewPanel from "@/components/dashboard/KnowledgeOverviewPanel";
import DailyBriefingPanel from "@/components/dashboard/DailyBriefingPanel";
import SuggestedActionsPanel from "@/components/dashboard/SuggestedActionsPanel";
import GoalsPanel from "@/components/dashboard/GoalsPanel";
import SyllabusPreviewPanel from "@/components/dashboard/SyllabusPreviewPanel";
import AcademicPreviewPanel from "@/components/dashboard/AcademicPreviewPanel";
import SchedulePreviewPanel from "@/components/dashboard/SchedulePreviewPanel";
import StreakPanel from "@/components/dashboard/StreakPanel";
import LeaderboardPreviewPanel from "@/components/dashboard/LeaderboardPreviewPanel";
import SeasonalSpotlightCard from "@/components/dashboard/SeasonalSpotlightCard";

type Subject = { id: number; name: string };
type TimetableEntry = {
  id: number;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  label: string;
  subject: Subject | null;
};
type Topic = { status: string };
type Chapter = { id: number; name: string; status: "pending" | "completed" | "revising"; order: number; topics?: Topic[] };
type FullSubject = { id: number; name: string; chapters: Chapter[] };
type WeatherData = {
  current: { temperature_2m: number; weather_code: number };
};
type DiscoverItem = {
  id: number;
  title: string;
  source: string;
  url: string;
  description: string | null;
  imageUrl: string | null;
  category: string | null;
  interestLabel: string;
  publishedAt: string | null;
};
type Term = {
  id: number;
  name: string;
  examDate: string | null;
  status: string;
  syllabusCoverage: string | null;
};
type Activity = { type: "log" | "score" | "reminder"; text: string; date: string };
type WeaknessNode = {
  subjectName: string;
  chapterName: string;
  topicName: string | null;
  status: "weak" | "strong" | "insufficient_data";
};
type Reminder = { id: number; text: string; dueAt: string; done: boolean };

export default function Dashboard({
  onNavigate,
  onOpenChat,
  onStartVoice,
}: {
  onNavigate: (s: Section) => void;
  onOpenChat?: () => void;
  onStartVoice?: () => void;
}) {
  const { settings } = useSettings();
  const { tasks, refresh: refreshTasks } = useDailyTasks();
  const [now, setNow] = useState<Date | null>(null);

  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [subjects, setSubjects] = useState<FullSubject[]>([]);
  const [discover, setDiscover] = useState<DiscoverItem[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [weakness, setWeakness] = useState<WeaknessNode[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [readingStreak, setReadingStreak] = useState(0);

  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    fetch("/api/timetable").then((r) => r.json()).then(setEntries).catch(() => {});
    fetch("/api/subjects").then((r) => r.json()).then(setSubjects).catch(() => {});
    fetch("/api/discover").then((r) => r.json()).then((d) => setDiscover(d.items ?? [])).catch(() => {});
    fetch("/api/terms").then((r) => r.json()).then(setTerms).catch(() => {});
    fetch("/api/activities").then((r) => r.json()).then(setActivities).catch(() => {});
    fetch("/api/weakness").then((r) => r.json()).then(setWeakness).catch(() => {});
    fetch("/api/reminders").then((r) => r.json()).then(setReminders).catch(() => {});
    fetch("/api/reading/streak").then((r) => r.json()).then((d) => setReadingStreak(d.streak ?? 0)).catch(() => {});
  }, []);

  useEffect(() => {
    if (settings.latitude == null || settings.longitude == null) return;
    fetch(`/api/weather?lat=${settings.latitude}&lon=${settings.longitude}`)
      .then((r) => r.json())
      .then((d) => {
        if (!d.error) setWeather(d);
      })
      .catch(() => {});
  }, [settings.latitude, settings.longitude]);

  const today = now?.getDay() ?? new Date().getDay();
  const todayEntries = entries.filter((e) => e.dayOfWeek === today).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const nextClass = todayEntries.find((e) => now && e.endTime >= now.toTimeString().slice(0, 5));

  const totalChapters = subjects.reduce((n, s) => n + s.chapters.length, 0);
  const completedChapters = subjects.reduce((n, s) => n + s.chapters.filter((c) => c.status === "completed").length, 0);
  const overallPct = totalChapters === 0 ? 0 : Math.round((completedChapters / totalChapters) * 100);

  const completedTasks = tasks.filter((t) => t.status === "completed").length;
  const taskPct = tasks.length === 0 ? null : Math.round((completedTasks / tasks.length) * 100);

  const nowMs = now?.getTime() ?? 0;
  const upcomingTerms = terms
    .filter((t) => t.examDate && new Date(t.examDate).getTime() >= nowMs)
    .sort((a, b) => new Date(a.examDate!).getTime() - new Date(b.examDate!).getTime())
    .slice(0, 3);

  const recommendations = weakness.filter((w) => w.status === "weak").slice(0, 3);
  const pendingReminders = reminders.filter((r) => !r.done);

  const dateStr = now
    ? now.toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" })
    : "";

  const recommendedAction = nextClass
    ? `Your next session is ${nextClass.label} at ${nextClass.startTime}.`
    : pendingReminders.length > 0
      ? `You have ${pendingReminders.length} reminder${pendingReminders.length === 1 ? "" : "s"} waiting.`
      : recommendations.length > 0
        ? `Consider reviewing ${recommendations[0].topicName ?? recommendations[0].chapterName}.`
        : null;

  return (
    <div className="space-y-5">
      {/* 1. Greeting */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[14px] border border-card-border bg-card px-6 py-6">
        <div>
          <h2 className="font-serif text-2xl italic tracking-tight text-foreground sm:text-3xl">
            {now ? greetingWithName(now.getHours(), settings.userName) : "Welcome"}
          </h2>
          <p className="mt-1 text-sm text-text-secondary">{dateStr}</p>
          {recommendedAction && <p className="mt-2 text-sm text-text-body">{recommendedAction}</p>}
        </div>
        {(onOpenChat || onStartVoice) && (
          <div className="flex flex-wrap gap-2">
            {onStartVoice && (
              <button
                onClick={onStartVoice}
                className="rounded-full bg-dark-sage px-3.5 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90"
              >
                Start Voice Assistant
              </button>
            )}
            {onOpenChat && (
              <button
                onClick={onOpenChat}
                className="rounded-full border border-card-border bg-background px-3.5 py-1.5 text-xs font-medium text-text-body transition-colors hover:text-foreground"
              >
                Open Chat
              </button>
            )}
          </div>
        )}
      </div>

      {/* 1b. Daily Intelligence Briefing — unified real signals, customizable in Settings */}
      <DailyBriefingPanel />

      {/* 1c. Suggested actions — real, dismissible nudges grounded in actual signals */}
      <SuggestedActionsPanel onNavigate={onNavigate} />

      {/* 2. Today's reminders */}
      <TodaysRemindersCard reminders={reminders} onOpen={() => onNavigate("whatsapp")} />

      {/* 3. Daily quote */}
      <DailyQuoteCard />

      {/* 3b. Seasonal spotlight — only renders during an active AIRA Moment */}
      <SeasonalSpotlightCard />

      {/* 4. AIRA daily planning conversation (morning or evening, whichever applies) */}
      <DailyCheckInCard tasks={tasks} refreshTasks={refreshTasks} />

      {/* 5. Today's Focus */}
      <TodaysFocusPanel tasks={tasks} refreshTasks={refreshTasks} />

      {/* 5b. Daily streak */}
      <StreakPanel />

      {/* 6. Reading Journey */}
      <ReadingJourneyPanel />

      {/* 7. Daily progress summary */}
      <DashboardCard title="Daily Progress Summary">
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <div className="flex items-center justify-between text-xs text-text-secondary">
              <span>Today&apos;s tasks</span>
              <span>{taskPct ?? 0}%</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-light-sage">
              <div className="h-full rounded-full bg-accent-sage" style={{ width: `${taskPct ?? 0}%` }} />
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between text-xs text-text-secondary">
              <span>Chapters completed</span>
              <span>{overallPct}%</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-light-sage">
              <div className="h-full rounded-full bg-accent-lavender" style={{ width: `${overallPct}%` }} />
            </div>
          </div>
          <div>
            <p className="text-xs text-text-secondary">Reading streak</p>
            <p className="mt-1.5 text-lg font-semibold text-foreground">
              {readingStreak > 0 ? `${readingStreak} day${readingStreak === 1 ? "" : "s"}` : "—"}
            </p>
          </div>
        </div>
      </DashboardCard>

      {/* 7b. Personal insights — overdue tasks, study recommendation, weekly trend */}
      <PersonalInsightsCard />

      {/* 7b2. Personal Intelligence Graph — real connections between goals/subjects/memories, confirm or dismiss suggestions */}
      <ConnectionsPanel />

      {/* 7c. Goals — active goals, milestones, real progress */}
      <GoalsPanel />

      {/* 7c2. Projects — active projects, blockers, upcoming milestones, recommended next step */}
      <ProjectsOverviewPanel onOpen={() => onNavigate("projects")} />

      {/* 7c3. Knowledge Studio — document library status, recent uploads, recent searches */}
      <KnowledgeOverviewPanel onOpen={() => onNavigate("knowledge")} />

      {/* 7d. Leaderboard preview */}
      <LeaderboardPreviewPanel onOpen={() => onNavigate("leaderboard")} />

      {/* 8. Upcoming exams */}
      <DashboardCard title="Upcoming Exams" action={<LinkOut onClick={() => onNavigate("academics")}>View all</LinkOut>}>
        {upcomingTerms.length === 0 ? (
          <p className="text-sm text-text-secondary">No exam dates set yet.</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-3">
            {upcomingTerms.map((t) => (
              <li key={t.id} className="rounded-[10px] bg-pale-gold/60 px-3 py-2">
                <p className="text-sm font-medium text-foreground">{t.name}</p>
                <p className="text-xs text-text-secondary">
                  {new Date(t.examDate!).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                </p>
              </li>
            ))}
          </ul>
        )}
      </DashboardCard>

      {/* 9. Academic cluster — Syllabus Intelligence and Academic Intelligence share
          an IntelligencePanel shell (see dashboard/DashboardCard.tsx) so their icon
          size, heading style, padding and card height line up exactly; kept in their
          own dedicated row, separate from the lighter Recommended/Activities cards,
          per "do not merge the two features" and "balanced two-column layout". */}
      <div className="grid gap-5 sm:grid-cols-2">
        <SyllabusPreviewPanel subjects={subjects} onOpen={() => onNavigate("syllabus")} />
        <AcademicPreviewPanel subjects={subjects} weakness={weakness} onOpen={() => onNavigate("academics")} />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <DashboardCard title="Recommended" action={<LinkOut onClick={() => onNavigate("academics")}>View all</LinkOut>}>
          {recommendations.length === 0 ? (
            <p className="text-sm text-text-secondary">
              {weakness.length === 0 ? "Take a diagnostic assessment to get recommendations." : "No weak areas flagged right now."}
            </p>
          ) : (
            <ul className="space-y-2">
              {recommendations.map((n, i) => (
                <li key={i} className="rounded-[10px] bg-pale-lavender/60 px-3 py-2 text-xs">
                  <p className="font-medium text-foreground">{n.topicName ?? n.chapterName}</p>
                  <p className="text-text-secondary">{n.subjectName}</p>
                </li>
              ))}
            </ul>
          )}
        </DashboardCard>
        <DashboardCard title="Recent Activities" action={<LinkOut onClick={() => onNavigate("activities")}>View all</LinkOut>}>
          {activities.length === 0 ? (
            <p className="text-sm text-text-secondary">No activity recorded yet.</p>
          ) : (
            <ul className="space-y-2">
              {activities.slice(0, 4).map((a, i) => (
                <li key={i} className="text-xs text-text-body">
                  <span className="line-clamp-1">{a.text}</span>
                  <span className="block text-text-muted">{new Date(a.date).toLocaleDateString()}</span>
                </li>
              ))}
            </ul>
          )}
        </DashboardCard>
      </div>

      {/* 10. Discover */}
      <DashboardCard title="Discover Highlights" action={<LinkOut onClick={() => onNavigate("discover")}>See more</LinkOut>}>
        {discover.length === 0 ? (
          <p className="text-sm text-text-secondary">Add interests in Settings to see personalized stories here.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            {discover.slice(0, 3).map((item) => (
              <a
                key={item.id}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group overflow-hidden rounded-[10px] border border-card-border bg-background"
              >
                <div className="aspect-[16/10] w-full overflow-hidden bg-pale-sage">
                  {item.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.imageUrl}
                      alt=""
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-xs text-text-muted">
                      {item.category ?? item.interestLabel}
                    </div>
                  )}
                </div>
                <div className="space-y-1 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-medium uppercase tracking-wide text-deep-sage">
                      {item.category ?? item.interestLabel}
                    </span>
                    {item.publishedAt && (
                      <span className="shrink-0 text-[10px] text-text-muted">
                        {new Date(item.publishedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                      </span>
                    )}
                  </div>
                  <p className="line-clamp-2 text-xs font-medium leading-snug text-foreground">{item.title}</p>
                </div>
              </a>
            ))}
          </div>
        )}
      </DashboardCard>

      {/* 11. Weather + schedule, demoted to the bottom */}
      <div className="grid gap-5 md:grid-cols-2">
        <DashboardCard title="Weather" action={<LinkOut onClick={() => onNavigate("schedule")}>Details</LinkOut>}>
          {weather ? (
            <div className="flex items-center gap-3">
              <WeatherGlyph code={weather.current.weather_code} />
              <div>
                <p className="text-2xl font-semibold text-foreground">{Math.round(weather.current.temperature_2m)}°C</p>
                <p className="text-xs text-text-secondary">
                  {describeWeatherCode(weather.current.weather_code)}
                  {settings.locationLabel ? ` · ${settings.locationLabel}` : ""}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-text-secondary">Share your location in Today&apos;s Schedule to see live weather.</p>
          )}
        </DashboardCard>

        <SchedulePreviewPanel todayEntries={todayEntries} onOpen={() => onNavigate("schedule")} />
      </div>
    </div>
  );
}

function WeatherGlyph({ code }: { code: number }) {
  const sun = code === 0;
  return (
    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="shrink-0 text-accent-sage">
      {sun ? (
        <>
          <circle cx="12" cy="12" r="4.5" />
          <path d="M12 2v3M12 19v3M4 12H1M23 12h-3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" strokeLinecap="round" />
        </>
      ) : (
        <path d="M7 18a4 4 0 1 1 .6-7.96A5 5 0 0 1 17 11a3.5 3.5 0 0 1 0 7H7Z" />
      )}
    </svg>
  );
}
