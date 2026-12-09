import { prisma } from "@/lib/db";

export type GoalTaskLike = { status: string };

// Completion is ALWAYS derived from real linked task status counts — never a
// stored/guessed number. A goal with zero linked tasks has no completion
// percentage at all (null), distinct from a genuine 0%.
export function computeGoalCompletion(tasks: GoalTaskLike[]): { completed: number; total: number; percent: number | null } {
  const total = tasks.length;
  const completed = tasks.filter((t) => t.status === "completed").length;
  return { completed, total, percent: total === 0 ? null : Math.round((completed / total) * 100) };
}

export async function getGoalsWithProgress(userId: string, status?: string) {
  const goals = await prisma.goal.findMany({
    where: status ? { userId, status } : { userId },
    include: {
      milestones: {
        orderBy: { order: "asc" },
        include: {
          tasks: { select: { id: true, status: true } },
          studyPlanItems: { select: { id: true, status: true } },
        },
      },
      tasks: { select: { id: true, title: true, status: true, date: true } },
      studyPlanItems: { select: { id: true, status: true } },
    },
    orderBy: [{ priority: "asc" }, { targetDate: "asc" }],
  });

  return goals.map((g) => {
    // A task/revision item can be linked via BOTH goalId (direct) and
    // milestoneId (its milestone's parent goal) at once — dedupe by a
    // model-prefixed key (DailyTask and StudyPlanItem ids aren't from the
    // same sequence, so a bare numeric id could collide between them) so
    // nothing is ever counted twice toward the goal's overall completion.
    // StudyPlanItem's "completed"/"pending"/"skipped" statuses map onto the
    // same "completed" bucket DailyTask uses — a revision item finished is
    // exactly as much real progress as a task finished.
    const byId = new Map<string, { status: string }>();
    for (const t of g.tasks) byId.set(`task-${t.id}`, t);
    for (const p of g.studyPlanItems) byId.set(`plan-${p.id}`, p);
    for (const m of g.milestones) {
      for (const t of m.tasks) byId.set(`task-${t.id}`, t);
      for (const p of m.studyPlanItems) byId.set(`plan-${p.id}`, p);
    }
    const progress = computeGoalCompletion([...byId.values()]);
    const milestones = g.milestones.map((m) => {
      const milestoneById = new Map<string, { status: string }>();
      for (const t of m.tasks) milestoneById.set(`task-${t.id}`, t);
      for (const p of m.studyPlanItems) milestoneById.set(`plan-${p.id}`, p);
      return {
        id: m.id,
        title: m.title,
        status: m.status,
        targetDate: m.targetDate,
        progress: computeGoalCompletion([...milestoneById.values()]),
      };
    });
    return {
      id: g.id,
      title: g.title,
      description: g.description,
      category: g.category,
      startDate: g.startDate,
      targetDate: g.targetDate,
      priority: g.priority,
      status: g.status,
      createdAt: g.createdAt,
      updatedAt: g.updatedAt,
      progress,
      milestones,
      linkedTasks: g.tasks.map((t) => ({ id: t.id, title: t.title, status: t.status, date: t.date })),
    };
  });
}
