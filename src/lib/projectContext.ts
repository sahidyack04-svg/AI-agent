import { prisma } from "@/lib/db";
import { getProjectsWithProgress, getProjectRecommendations } from "@/lib/projects";

/**
 * Compact project-state block for chat/voice — same "only what's actually
 * saved" rule as academicContext.ts/personalContext.ts. Only ever lists real
 * projects/progress/blockers; never invents a status or recommendation.
 */
export async function buildProjectContextBlock(userId: string): Promise<string> {
  const active = await getProjectsWithProgress(userId, "active");
  if (active.length === 0) return "";

  const lines: string[] = [];
  for (const p of active.slice(0, 5)) {
    const pct = p.progress.percent;
    const pctText = pct === null ? "no tasks tracked yet" : `${pct}% of tasks done`;
    const blockedText = p.blockedTaskCount > 0 ? `, ${p.blockedTaskCount} blocked task${p.blockedTaskCount === 1 ? "" : "s"}` : "";
    const staleText = p.isStale ? `, no activity in ${p.daysSinceActivity} days` : "";
    lines.push(`- "${p.name}" (${p.category ?? "project"}): ${pctText}${blockedText}${staleText}`);
  }

  const recommendations = await getProjectRecommendations(userId);
  if (recommendations.length > 0) {
    const r = recommendations[0];
    lines.push(`- Suggested next step: "${r.taskTitle}" on project "${r.projectName}" (${r.reason})`);
  }

  if (await prisma.project.count({ where: { userId, status: "planning" } }).then((c) => c > 0)) {
    lines.push(`- There are also project(s) still in the planning stage — ask if they want help structuring one.`);
  }

  return `The user's current project state (use this, don't ask what they already told you):\n${lines.join("\n")}`;
}
