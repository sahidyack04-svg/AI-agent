// Daily Intelligence Briefing — pure aggregation of signals OTHER systems
// already compute (deadlines.ts, goals.ts, projects.ts, knowledgeSearch.ts,
// studyRecommendation.ts, weather.ts). No new ranking/statistics logic
// lives here; every figure traces back to a real saved row. Customizable
// via Settings.briefingSections (comma-separated section keys).
import { prisma } from "@/lib/db";
import { getUpcomingDeadlines } from "@/lib/deadlines";
import { getGoalsWithProgress } from "@/lib/goals";
import { getProjectsWithProgress } from "@/lib/projects";
import { getKnowledgeDashboardSummary } from "@/lib/knowledgeSearch";
import { computeStudyRecommendations } from "@/lib/studyRecommendation";
import { getProjectRecommendations } from "@/lib/projects";
import { fetchCurrentWeather } from "@/lib/weather";
import { localDateKey, parseDateKey } from "@/lib/dateKey";

export const BRIEFING_SECTIONS = ["tasks", "deadlines", "goals", "projects", "knowledge", "weather", "recommendation"] as const;
export type BriefingSection = (typeof BRIEFING_SECTIONS)[number];

function enabledSections(raw: string | null | undefined): Set<BriefingSection> {
  if (!raw?.trim()) return new Set(BRIEFING_SECTIONS);
  const requested = raw.split(",").map((s) => s.trim());
  return new Set(BRIEFING_SECTIONS.filter((s) => requested.includes(s)));
}

export async function buildDailyBriefing(userId: string) {
  const settings = await prisma.settings.findUnique({ where: { userId } });
  const sections = enabledSections(settings?.briefingSections);

  const today = parseDateKey(localDateKey());
  const result: Record<string, unknown> = { sections: [...sections] };

  if (sections.has("tasks")) {
    const tasks = await prisma.dailyTask.findMany({
      where: { userId, date: today, status: { in: ["todo", "in_progress"] } },
      orderBy: [{ priority: "asc" }, { order: "asc" }],
      select: { id: true, title: true, priority: true, dueTime: true },
      take: 10,
    });
    result.priorities = tasks;
  }

  if (sections.has("deadlines")) {
    result.deadlines = await getUpcomingDeadlines(userId, 7);
  }

  if (sections.has("goals")) {
    const goals = await getGoalsWithProgress(userId, "active");
    result.goals = goals.slice(0, 5).map((g) => ({ id: g.id, title: g.title, progress: g.progress }));
  }

  if (sections.has("projects")) {
    const projects = await getProjectsWithProgress(userId, "active");
    result.projects = projects.slice(0, 5).map((p) => ({ id: p.id, name: p.name, progress: p.progress, blockedTaskCount: p.blockedTaskCount, isStale: p.isStale }));
  }

  if (sections.has("knowledge")) {
    result.knowledge = await getKnowledgeDashboardSummary(userId);
  }

  if (sections.has("weather") && settings?.latitude && settings?.longitude) {
    result.weather = await fetchCurrentWeather(settings.latitude, settings.longitude);
    result.locationLabel = settings.locationLabel ?? null;
  }

  if (sections.has("recommendation")) {
    // Real priority order: an overdue/urgent academic need beats a stale
    // project beats nothing — never a generic "stay productive" filler.
    const [studyRecs, projectRecs] = await Promise.all([computeStudyRecommendations(userId, 1), getProjectRecommendations(userId)]);
    if (studyRecs.length > 0 && studyRecs[0].urgency === "urgent") {
      result.recommendation = { type: "study", text: studyRecs[0].reason };
    } else if (projectRecs.length > 0) {
      result.recommendation = { type: "project", text: `${projectRecs[0].taskTitle} on "${projectRecs[0].projectName}" — ${projectRecs[0].reason}` };
    } else if (studyRecs.length > 0) {
      result.recommendation = { type: "study", text: studyRecs[0].reason };
    } else {
      result.recommendation = null;
    }
  }

  return result;
}
