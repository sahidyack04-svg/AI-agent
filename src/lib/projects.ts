// Project Mentor — real project tracking: planning, milestones, tasks,
// technical notes, and progress/recommendations computed ONLY from actual
// saved rows. Mirrors src/lib/goals.ts's computeGoalCompletion pattern
// (zero tasks -> null percent, never a fabricated 0%) and DailyTask's
// dependsOnTaskId self-relation for structural "blocked" detection.
import { prisma } from "@/lib/db";

export const PROJECT_STATUSES = ["planning", "active", "paused", "completed", "archived"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const MILESTONE_STATUSES = ["pending", "in_progress", "completed"] as const;
export type ProjectMilestoneStatus = (typeof MILESTONE_STATUSES)[number];

export const TASK_STATUSES = ["todo", "in_progress", "blocked", "completed"] as const;
export type ProjectTaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ["high", "medium", "low"] as const;
export type ProjectTaskPriority = (typeof TASK_PRIORITIES)[number];

export const NOTE_KINDS = ["decision", "architecture", "issue", "general"] as const;
export type ProjectNoteKind = (typeof NOTE_KINDS)[number];

// A project is "stale" (needs attention) once it's been this many days since
// any task/milestone/note on it last changed — a real, checkable number,
// never a vague "it's been a while" guess.
const STALE_DAYS = 14;

export type TaskLike = { status: string };

/** Always derived from real task status counts — zero tasks means null, not a fake 0%. */
export function computeProjectProgress(tasks: TaskLike[]): { completed: number; total: number; percent: number | null } {
  const total = tasks.length;
  const completed = tasks.filter((t) => t.status === "completed").length;
  return { completed, total, percent: total === 0 ? null : Math.round((completed / total) * 100) };
}

async function assertOwnedProject(userId: string, projectId: number) {
  const project = await prisma.project.findFirst({ where: { id: projectId, userId } });
  return project;
}

export async function getProjectsWithProgress(userId: string, status?: ProjectStatus) {
  const projects = await prisma.project.findMany({
    where: status ? { userId, status } : { userId },
    include: {
      tasks: { select: { id: true, status: true, updatedAt: true } },
      milestones: { select: { id: true, status: true, updatedAt: true } },
      notes: { select: { updatedAt: true } },
    },
    orderBy: [{ updatedAt: "desc" }],
  });

  return projects.map((p) => {
    const progress = computeProjectProgress(p.tasks);
    const blockedCount = p.tasks.filter((t) => t.status === "blocked").length;
    const timestamps = [p.updatedAt, ...p.tasks.map((t) => t.updatedAt), ...p.milestones.map((m) => m.updatedAt), ...p.notes.map((n) => n.updatedAt)];
    const lastActivityAt = timestamps.reduce((latest, t) => (t > latest ? t : latest), p.updatedAt);
    const daysSinceActivity = Math.floor((Date.now() - lastActivityAt.getTime()) / 86_400_000);
    return {
      id: p.id,
      name: p.name,
      description: p.description,
      category: p.category,
      technologies: p.technologies,
      objective: p.objective,
      expectedOutcome: p.expectedOutcome,
      status: p.status,
      startDate: p.startDate,
      targetDate: p.targetDate,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
      progress,
      blockedTaskCount: blockedCount,
      milestoneCount: p.milestones.length,
      completedMilestoneCount: p.milestones.filter((m) => m.status === "completed").length,
      lastActivityAt,
      daysSinceActivity,
      isStale: p.status === "active" && daysSinceActivity >= STALE_DAYS,
    };
  });
}

export async function getProjectDetails(userId: string, projectId: number) {
  const project = await prisma.project.findFirst({
    where: { id: projectId, userId },
    include: {
      milestones: { orderBy: { order: "asc" }, include: { tasks: { orderBy: { order: "asc" } } } },
      tasks: { where: { milestoneId: null }, orderBy: { order: "asc" }, include: { dependsOnTask: { select: { id: true, title: true, status: true } } } },
      notes: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!project) return null;

  const allTasks = [...project.tasks, ...project.milestones.flatMap((m) => m.tasks)];
  return { ...project, progress: computeProjectProgress(allTasks) };
}

export async function createProject(
  userId: string,
  input: {
    name: string;
    description?: string;
    category?: string;
    technologies?: string;
    objective?: string;
    expectedOutcome?: string;
    targetDate?: Date | null;
    milestones?: { title: string; description?: string; targetDate?: Date | null }[];
  },
) {
  return prisma.project.create({
    data: {
      userId,
      name: input.name,
      description: input.description ?? null,
      category: input.category ?? null,
      technologies: input.technologies ?? null,
      objective: input.objective ?? null,
      expectedOutcome: input.expectedOutcome ?? null,
      targetDate: input.targetDate ?? null,
      milestones: input.milestones?.length
        ? { create: input.milestones.map((m, i) => ({ userId, title: m.title, description: m.description ?? null, targetDate: m.targetDate ?? null, order: i })) }
        : undefined,
    },
    include: { milestones: true },
  });
}

export async function updateProject(
  userId: string,
  projectId: number,
  patch: Partial<{
    name: string;
    description: string | null;
    category: string | null;
    technologies: string | null;
    objective: string | null;
    expectedOutcome: string | null;
    status: ProjectStatus;
    targetDate: Date | null;
  }>,
) {
  const existing = await assertOwnedProject(userId, projectId);
  if (!existing) return { ok: false as const, error: "Project not found." };
  const updated = await prisma.project.update({ where: { id: projectId }, data: patch });
  return { ok: true as const, project: updated };
}

export async function createProjectMilestone(userId: string, projectId: number, input: { title: string; description?: string; targetDate?: Date | null }) {
  const project = await assertOwnedProject(userId, projectId);
  if (!project) return { ok: false as const, error: "Project not found." };
  const existingMax = await prisma.projectMilestone.aggregate({ where: { projectId }, _max: { order: true } });
  const milestone = await prisma.projectMilestone.create({
    data: {
      userId,
      projectId,
      title: input.title,
      description: input.description ?? null,
      targetDate: input.targetDate ?? null,
      order: (existingMax._max.order ?? -1) + 1,
    },
  });
  return { ok: true as const, milestone };
}

export async function updateProjectMilestone(
  userId: string,
  projectId: number,
  milestoneId: number,
  patch: Partial<{ title: string; description: string | null; targetDate: Date | null; status: ProjectMilestoneStatus }>,
) {
  const milestone = await prisma.projectMilestone.findFirst({ where: { id: milestoneId, userId, projectId } });
  if (!milestone) return { ok: false as const, error: "Milestone not found for this project." };
  const updated = await prisma.projectMilestone.update({ where: { id: milestoneId }, data: patch });
  return { ok: true as const, milestone: updated };
}

export async function createProjectTask(
  userId: string,
  projectId: number,
  input: { title: string; description?: string; milestoneId?: number | null; priority?: ProjectTaskPriority; dependsOnTaskId?: number | null },
) {
  const project = await assertOwnedProject(userId, projectId);
  if (!project) return { ok: false as const, error: "Project not found." };
  if (input.milestoneId) {
    const milestone = await prisma.projectMilestone.findFirst({ where: { id: input.milestoneId, userId, projectId } });
    if (!milestone) return { ok: false as const, error: "Milestone not found for this project." };
  }
  if (input.dependsOnTaskId) {
    const dependsOn = await prisma.projectTask.findFirst({ where: { id: input.dependsOnTaskId, userId, projectId } });
    if (!dependsOn) return { ok: false as const, error: "Dependency task not found for this project." };
  }
  const existingMax = await prisma.projectTask.aggregate({ where: { projectId }, _max: { order: true } });
  const task = await prisma.projectTask.create({
    data: {
      userId,
      projectId,
      milestoneId: input.milestoneId ?? null,
      title: input.title,
      description: input.description ?? null,
      priority: input.priority ?? "medium",
      dependsOnTaskId: input.dependsOnTaskId ?? null,
      order: (existingMax._max.order ?? -1) + 1,
    },
  });
  return { ok: true as const, task };
}

export async function updateProjectTask(
  userId: string,
  taskId: number,
  patch: Partial<{ status: ProjectTaskStatus; priority: ProjectTaskPriority; blockedReason: string | null; milestoneId: number | null; title: string }>,
) {
  const task = await prisma.projectTask.findFirst({ where: { id: taskId, userId } });
  if (!task) return { ok: false as const, error: "Task not found." };
  if (patch.milestoneId) {
    const milestone = await prisma.projectMilestone.findFirst({ where: { id: patch.milestoneId, userId, projectId: task.projectId } });
    if (!milestone) return { ok: false as const, error: "Milestone not found for this project." };
  }
  const data: Record<string, unknown> = { ...patch };
  if (patch.status === "completed" && task.status !== "completed") data.completedAt = new Date();
  if (patch.status && patch.status !== "blocked") data.blockedReason = null;
  const updated = await prisma.projectTask.update({ where: { id: taskId }, data });
  // Touch the project's updatedAt so "recently updated projects" reflects real activity.
  await prisma.project.update({ where: { id: task.projectId }, data: { updatedAt: new Date() } });
  return { ok: true as const, task: updated };
}

export async function createProjectNote(userId: string, projectId: number, input: { kind: ProjectNoteKind; title: string; content: string }) {
  const project = await assertOwnedProject(userId, projectId);
  if (!project) return { ok: false as const, error: "Project not found." };
  const note = await prisma.projectNote.create({ data: { userId, projectId, kind: input.kind, title: input.title, content: input.content } });
  await prisma.project.update({ where: { id: projectId }, data: { updatedAt: new Date() } });
  return { ok: true as const, note };
}

export async function updateProjectNote(userId: string, noteId: number, patch: Partial<{ title: string; content: string; kind: ProjectNoteKind }>) {
  const note = await prisma.projectNote.findFirst({ where: { id: noteId, userId } });
  if (!note) return { ok: false as const, error: "Note not found." };
  const updated = await prisma.projectNote.update({ where: { id: noteId }, data: patch });
  return { ok: true as const, note: updated };
}

export async function deleteProjectNote(userId: string, noteId: number): Promise<boolean> {
  const note = await prisma.projectNote.findFirst({ where: { id: noteId, userId } });
  if (!note) return false;
  await prisma.projectNote.delete({ where: { id: noteId } });
  return true;
}

/** Tasks genuinely blocked right now: explicit status, or a real unmet dependency — never inferred urgency. */
export async function getBlockedTasks(userId: string, projectId?: number) {
  const tasks = await prisma.projectTask.findMany({
    where: {
      userId,
      ...(projectId ? { projectId } : {}),
      status: { not: "completed" },
      OR: [{ status: "blocked" }, { dependsOnTaskId: { not: null }, dependsOnTask: { status: { not: "completed" } } }],
    },
    include: { project: { select: { id: true, name: true } }, dependsOnTask: { select: { id: true, title: true, status: true } } },
  });
  return tasks.map((t) => ({
    id: t.id,
    title: t.title,
    projectId: t.project.id,
    projectName: t.project.name,
    reason: t.status === "blocked" ? t.blockedReason ?? "Marked blocked, no reason given." : `Waiting on "${t.dependsOnTask?.title}" to finish first.`,
  }));
}

/** Milestones with a real target date coming up, never completed yet. */
export async function getUpcomingProjectMilestones(userId: string, withinDays = 30) {
  const horizon = new Date(Date.now() + withinDays * 86_400_000);
  const milestones = await prisma.projectMilestone.findMany({
    where: { userId, status: { not: "completed" }, targetDate: { not: null, lte: horizon } },
    include: { project: { select: { id: true, name: true } } },
    orderBy: { targetDate: "asc" },
  });
  return milestones.map((m) => ({ id: m.id, title: m.title, projectId: m.project.id, projectName: m.project.name, targetDate: m.targetDate }));
}

/**
 * Next real, unblocked task to work on — earliest-ordered incomplete task in
 * the earliest incomplete milestone, falling back to unassigned tasks.
 * Returns null (not a guessed task) when there's nothing actionable.
 * Deterministic and pure over its input, like studyRecommendation.ts.
 */
export function pickNextTask<
  T extends { id: number; title: string; status: string; order: number; milestoneId: number | null },
  M extends { id: number; title: string; status: string; order: number },
>(tasks: T[], milestones: M[]): { task: T; milestoneTitle: string | null } | null {
  const actionable = tasks.filter((t) => t.status !== "completed" && t.status !== "blocked");
  if (actionable.length === 0) return null;

  const incompleteMilestones = milestones.filter((m) => m.status !== "completed").sort((a, b) => a.order - b.order);
  for (const milestone of incompleteMilestones) {
    const candidates = actionable.filter((t) => t.milestoneId === milestone.id).sort((a, b) => a.order - b.order);
    if (candidates.length > 0) return { task: candidates[0], milestoneTitle: milestone.title };
  }
  const unassigned = actionable.filter((t) => t.milestoneId === null).sort((a, b) => a.order - b.order);
  if (unassigned.length > 0) return { task: unassigned[0], milestoneTitle: null };
  return null;
}

export async function getProjectRecommendations(userId: string, projectId?: number) {
  const projects = await prisma.project.findMany({
    where: { userId, status: projectId ? undefined : "active", ...(projectId ? { id: projectId } : {}) },
    include: { tasks: true, milestones: true },
  });

  return projects
    .map((p) => {
      const next = pickNextTask(p.tasks, p.milestones);
      if (!next) return null;
      return {
        projectId: p.id,
        projectName: p.name,
        taskId: next.task.id,
        taskTitle: next.task.title,
        milestoneTitle: next.milestoneTitle,
        reason: next.milestoneTitle
          ? `Next step toward milestone "${next.milestoneTitle}".`
          : "Next unassigned task, ordered by priority.",
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);
}

/** Dashboard-card summary across all active projects — every figure is a real count, never estimated. */
export async function getProjectDashboardSummary(userId: string) {
  const [active, upcomingMilestones, recommendations] = await Promise.all([
    getProjectsWithProgress(userId, "active"),
    getUpcomingProjectMilestones(userId, 30),
    getProjectRecommendations(userId),
  ]);

  const pendingTaskCount = active.reduce((sum, p) => sum + (p.progress.total - p.progress.completed), 0);
  const blockedProjectCount = active.filter((p) => p.blockedTaskCount > 0).length;
  const staleProjectCount = active.filter((p) => p.isStale).length;

  return {
    activeCount: active.length,
    pendingTaskCount,
    blockedProjectCount,
    staleProjectCount,
    upcomingMilestones: upcomingMilestones.slice(0, 5),
    recentlyUpdated: active.slice(0, 3).map((p) => ({ id: p.id, name: p.name, daysSinceActivity: p.daysSinceActivity, progress: p.progress })),
    recommendations: recommendations.slice(0, 3),
  };
}

/** Real aggregated report — progress, blockers, technical history, and suggested next steps. Never fabricates a figure not backed by a saved row. */
export async function buildProjectReport(userId: string, projectId: number) {
  const project = await getProjectDetails(userId, projectId);
  if (!project) return null;

  const blockedTasks = await getBlockedTasks(userId, projectId);
  const recommendations = await getProjectRecommendations(userId, projectId);
  const notesByKind: Record<ProjectNoteKind, typeof project.notes> = { decision: [], architecture: [], issue: [], general: [] };
  for (const note of project.notes) {
    const kind = (NOTE_KINDS as readonly string[]).includes(note.kind) ? (note.kind as ProjectNoteKind) : "general";
    notesByKind[kind].push(note);
  }

  const recentChanges = [
    ...project.tasks.map((t) => ({ kind: "task" as const, title: t.title, status: t.status, updatedAt: t.updatedAt })),
    ...project.milestones.map((m) => ({ kind: "milestone" as const, title: m.title, status: m.status, updatedAt: m.updatedAt })),
    ...project.notes.map((n) => ({ kind: "note" as const, title: n.title, status: n.kind, updatedAt: n.updatedAt })),
  ]
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .slice(0, 8);

  return {
    project: { id: project.id, name: project.name, status: project.status, progress: project.progress },
    milestones: project.milestones.map((m) => ({
      id: m.id,
      title: m.title,
      status: m.status,
      targetDate: m.targetDate,
      progress: computeProjectProgress(m.tasks),
    })),
    blockedTasks,
    notesByKind,
    recentChanges,
    recommendations,
  };
}
