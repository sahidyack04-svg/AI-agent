// Real tool-calling for the production (Gemini) chat path — gives AIRA the
// same kind of task/reminder/memory actions the local Ollama path already
// has via its separate keyword-triggered extractor functions, but through
// AI SDK's native tool-calling instead. Deliberately scoped to safe,
// reversible operations (direct create/complete/postpone/save), matching the
// existing app's established pattern where only genuinely irreversible
// actions (delete) get a confirm-first flow — this module intentionally
// does NOT expose a delete tool, to avoid an LLM permanently removing data
// through a tool-call path with no confirmation step.
//
// createAiraTools(userId) is a factory, not a static export: the caller
// (the chat route) resolves the authenticated user ONCE via requireUserId()
// and closes over that value here — the model never supplies or chooses an
// identity, and every query below is scoped to that same userId, so one
// account's tools can never read or mutate another account's data, even if
// the model hallucinates an id that happens to belong to someone else.
import { tool } from "ai";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { localDateKey, parseDateKey, startOfLocalDay } from "@/lib/dateKey";
import { resolveRelativeDate } from "@/lib/relativeDay";
import { getUpcomingDeadlines } from "@/lib/deadlines";
import { upsertMemory } from "@/lib/memoryStore";
import { getGoalsWithProgress } from "@/lib/goals";
import { recordQualifyingActivity } from "@/lib/streaks";
import { awardLeaderboardPoints } from "@/lib/leaderboard";
import { proposeDailyPlan, suggestOrder } from "@/lib/dailyPlanning";
import { computeWeaknessAnalysis } from "@/lib/weakness";
import { computeTopicMastery } from "@/lib/mastery";
import { computeStudyRecommendations } from "@/lib/studyRecommendation";
import { getMistakes, recommendRevisionFromMistakes } from "@/lib/mistakes";
import { generateAssessmentForUser } from "@/lib/assessmentGeneration";
import { generateStudyPlan } from "@/lib/studyPlan";
import { evaluateFormula } from "@/lib/mathVerify";
import { getRelevantConnections, ENTITY_TYPES, type EntityType } from "@/lib/intelligenceGraph";
import { searchDocuments } from "@/lib/knowledgeSearch";
import { nearbyPlaces, localNews, forwardGeocode, haversineKm, NEARBY_CATEGORIES, type NearbyCategory } from "@/lib/location";
import { describeWeatherCode } from "@/lib/weather";
import { buildDailyBriefing } from "@/lib/dailyBriefing";
import { startFocusSession, endFocusSession, getFocusProgress } from "@/lib/focusSessions";
import { createDecision, updateDecision, getDecisions, getDecisionDetails } from "@/lib/decisions";
import { generateWeeklyReview, weekStartOf } from "@/lib/weeklyReview";
import { createSkill, addSkillActivity, addSkillResource, getSkillsWithProgress, getSkillDetails, SKILL_ACTIVITY_KINDS, type SkillActivityKind } from "@/lib/skills";
import { getPendingSuggestions } from "@/lib/suggestedActions";
import {
  getProjectsWithProgress,
  getProjectDetails,
  createProject,
  updateProject,
  createProjectMilestone,
  updateProjectMilestone,
  createProjectTask,
  updateProjectTask,
  createProjectNote,
  buildProjectReport,
  getProjectRecommendations,
  PROJECT_STATUSES,
  MILESTONE_STATUSES,
  TASK_STATUSES,
  TASK_PRIORITIES,
  NOTE_KINDS,
  type ProjectStatus,
  type ProjectMilestoneStatus,
  type ProjectTaskStatus,
  type ProjectTaskPriority,
  type ProjectNoteKind,
} from "@/lib/projects";

const dateOptsSchema = z.object({
  relative_days: z.number().optional().describe("0 = today, 1 = tomorrow, 2 = day after tomorrow, etc. Omit if weekday or specific_date is given."),
  weekday: z.string().optional().describe("e.g. 'Friday' — the NEXT occurrence of that weekday. Omit if relative_days or specific_date is given."),
  specific_date: z.string().optional().describe("YYYY-MM-DD, only if the user named an explicit calendar date."),
});

function resolveDate(opts: z.infer<typeof dateOptsSchema>): Date {
  return resolveRelativeDate(new Date(), {
    relativeDays: opts.relative_days,
    weekday: opts.weekday ?? null,
    specificDate: opts.specific_date ?? null,
  });
}

async function openTasksToday(userId: string) {
  const today = parseDateKey(localDateKey());
  const tasks = await prisma.dailyTask.findMany({
    where: { userId, date: today, status: { in: ["todo", "in_progress"] } },
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
  });
  return tasks.map((t) => ({ id: t.id, title: t.title, priority: t.priority, dueTime: t.dueTime, estimatedMinutes: t.estimatedMinutes }));
}

export function createAiraTools(userId: string) {
  // Guards every mutating (create/update/delete-adjacent) tool below against
  // the model calling the SAME action with the SAME arguments more than once
  // in a single request's multi-step tool loop (stopWhen: isStepCount(8) in
  // ollama.ts allows up to 8 steps, and a model can genuinely repeat a call —
  // e.g. after misreading its own tool result). Scoped to one Map per
  // createAiraTools() call, which itself runs fresh per chat request, so this
  // never suppresses a legitimate action in a LATER, separate conversation
  // turn — only an exact-argument repeat within the same turn's tool loop.
  const writesThisRequest = new Map<string, Promise<unknown>>();
  function dedupedWrite<Args, Result>(toolName: string, args: Args, run: () => Promise<Result>): Promise<Result> {
    const key = `${toolName}:${JSON.stringify(args)}`;
    const existing = writesThisRequest.get(key);
    if (existing) return existing as Promise<Result>;
    const promise = run();
    writesThisRequest.set(key, promise);
    return promise;
  }

  const getTasksTool = tool({
    description: "Get the user's current open (not completed) daily tasks, most relevant ones from today first.",
    inputSchema: z.object({
      scope: z.enum(["today", "all_open"]).default("today").describe("'today' = only today's tasks, 'all_open' = all open tasks across all dates"),
    }),
    execute: async ({ scope }) => {
      const today = parseDateKey(localDateKey());
      const where = scope === "today" ? { userId, date: today } : { userId, status: { in: ["todo", "in_progress"] } };
      const tasks = await prisma.dailyTask.findMany({
        where,
        orderBy: { date: "asc" },
        select: { id: true, title: true, status: true, category: true, priority: true, date: true },
        take: 30,
      });
      return { tasks: tasks.map((t) => ({ ...t, date: t.date.toISOString().slice(0, 10) })) };
    },
  });

  const getRemindersTool = tool({
    description: "Get the user's currently scheduled reminders.",
    inputSchema: z.object({}),
    execute: async () => {
      const reminders = await prisma.reminder.findMany({
        where: { userId, status: "scheduled" },
        orderBy: { dueAt: "asc" },
        select: { id: true, text: true, dueAt: true, repeat: true, channel: true },
        take: 20,
      });
      return { reminders: reminders.map((r) => ({ ...r, dueAt: r.dueAt.toISOString() })) };
    },
  });

  const searchMemoriesTool = tool({
    description: "Search the user's saved long-term memories (preferences, goals, projects, context) by keyword.",
    inputSchema: z.object({ query: z.string().describe("Keyword(s) to search for in memory label/content") }),
    execute: async ({ query }) => {
      const entries = await prisma.memoryEntry.findMany({ where: { userId, pinned: true } });
      const q = query.toLowerCase();
      const matches = entries.filter((m) => m.label.toLowerCase().includes(q) || m.content.toLowerCase().includes(q));
      return { memories: matches.slice(0, 10).map((m) => ({ label: m.label, content: m.content, category: m.category })) };
    },
  });

  const createTaskTool = tool({
    description:
      "Create a new task for the user on a given day. Reversible — the user can edit or delete it from Today's Focus. Pass goalId and/or milestoneId (from a prior get_goals call) to link it to a goal when breaking a goal down into tasks.",
    inputSchema: z.object({
      title: z.string(),
      category: z.enum(["study", "assignment", "reading", "personal", "other"]).default("other"),
      priority: z.enum(["high", "medium", "low"]).default("medium"),
      goalId: z.number().optional().describe("Real goal id from get_goals — never guess."),
      milestoneId: z.number().optional().describe("Real milestone id from get_goals — never guess."),
      ...dateOptsSchema.shape,
    }),
    execute: async (args) =>
      dedupedWrite("create_task", args, async () => {
        const { title, category, priority, goalId, milestoneId, ...dateOpts } = args;
        if (goalId) {
          const goal = await prisma.goal.findFirst({ where: { id: goalId, userId } });
          if (!goal) return { ok: false, error: "No goal with that id exists." };
        }
        if (milestoneId) {
          const milestone = await prisma.milestone.findFirst({ where: { id: milestoneId, userId } });
          if (!milestone) return { ok: false, error: "No milestone with that id exists." };
        }
        const date = startOfLocalDay(resolveDate(dateOpts));
        const existingMax = await prisma.dailyTask.aggregate({ where: { userId, date }, _max: { order: true } });
        const created = await prisma.dailyTask.create({
          data: { userId, title, category, priority, date, order: (existingMax._max.order ?? -1) + 1, goalId, milestoneId },
        });
        return { ok: true, taskId: created.id, title: created.title, date: localDateKey(date), goalId: created.goalId, milestoneId: created.milestoneId };
      }),
  });

  const completeTaskTool = tool({
    description: "Mark a task as completed. The taskId MUST come from a prior get_tasks call — never guess an id.",
    inputSchema: z.object({ taskId: z.number() }),
    execute: async (args) =>
      dedupedWrite("complete_task", args, async () => {
        const task = await prisma.dailyTask.findFirst({ where: { id: args.taskId, userId } });
        if (!task) return { ok: false, error: "No task with that id exists." };
        const wasAlreadyCompleted = task.status === "completed";
        const completed = await prisma.dailyTask.update({
          where: { id: args.taskId },
          data: { status: "completed", completedAt: new Date() },
        });
        if (!wasAlreadyCompleted) {
          await recordQualifyingActivity(userId, "task");
          await awardLeaderboardPoints(userId, "task_completed", "DailyTask", completed.id);
        }
        return { ok: true, title: completed.title };
      }),
  });

  const postponeTaskTool = tool({
    description: "Move a task to a different day. The taskId MUST come from a prior get_tasks call — never guess an id.",
    inputSchema: z.object({ taskId: z.number(), ...dateOptsSchema.shape }),
    execute: async (args) =>
      dedupedWrite("postpone_task", args, async () => {
        const { taskId, ...dateOpts } = args;
        const task = await prisma.dailyTask.findFirst({ where: { id: taskId, userId } });
        if (!task) return { ok: false, error: "No task with that id exists." };
        const newDate = startOfLocalDay(resolveDate(dateOpts));
        const moved = await prisma.dailyTask.update({ where: { id: taskId }, data: { date: newDate, status: "todo" } });
        return { ok: true, title: moved.title, newDate: localDateKey(newDate) };
      }),
  });

  const createReminderTool = tool({
    description:
      "Create an app reminder for the user (shown in their Reminders list, not sent via WhatsApp). Reversible — the user can edit or cancel it.",
    inputSchema: z.object({
      text: z.string(),
      time: z.string().default("09:00").describe("HH:mm, 24-hour, local time"),
      repeat: z.enum(["once", "daily", "weekly"]).default("once"),
      ...dateOptsSchema.shape,
    }),
    execute: async (args) =>
      dedupedWrite("create_reminder", args, async () => {
        const { text, time, repeat, ...dateOpts } = args;
        const date = resolveDate(dateOpts);
        const [h, m] = time.split(":").map(Number);
        const dueAt = new Date(date);
        dueAt.setHours(Number.isFinite(h) ? h : 9, Number.isFinite(m) ? m : 0, 0, 0);
        const reminder = await prisma.reminder.create({
          data: { userId, text, dueAt, channel: "app", repeat, status: "scheduled" },
        });
        return { ok: true, reminderId: reminder.id, text: reminder.text, dueAt: dueAt.toISOString() };
      }),
  });

  const saveMemoryTool = tool({
    description:
      "Save a useful, durable fact about the user (preference, goal, project, recurring instruction) for future conversations. Do NOT use for temporary/one-off details. Never invent facts the user didn't actually state.",
    inputSchema: z.object({
      label: z.string().describe("Short label, e.g. 'Preferred study time'"),
      content: z.string().describe("The fact itself"),
      category: z.enum(["preference", "goal", "project", "instruction", "context", "plan", "other"]).default("other"),
      confidence: z.number().min(0).max(1).default(0.8).describe("How confident you are this is accurate and worth remembering long-term"),
    }),
    execute: async (args) =>
      dedupedWrite("save_memory", args, async () => {
        const result = await upsertMemory(userId, { ...args, source: "ai_inferred" });
        if (result.protected) {
          return { ok: true, label: result.label, updated: false, note: "The user already has an explicitly saved memory with this label — kept their version instead of overwriting it." };
        }
        return { ok: true, label: result.label, updated: result.wasUpdate };
      }),
  });

  // --- Phase 2: Goals -----------------------------------------------------

  const getGoalsTool = tool({
    description:
      "Get the user's goals with REAL progress computed from their actual linked tasks — never estimate progress yourself. progress.percent is null when a goal has zero linked tasks — say \"no tasks linked yet\" or similar, NOT \"0%\", since 0% would wrongly imply tracked work that hasn't started.",
    inputSchema: z.object({ status: z.enum(["active", "completed", "abandoned", "all"]).default("active") }),
    execute: async ({ status }) => {
      const goals = await getGoalsWithProgress(userId, status === "all" ? undefined : status);
      return {
        goals: goals.map((g) => ({
          id: g.id,
          title: g.title,
          category: g.category,
          priority: g.priority,
          status: g.status,
          targetDate: g.targetDate?.toISOString().slice(0, 10) ?? null,
          progress: g.progress,
          milestoneCount: g.milestones.length,
        })),
      };
    },
  });

  const createGoalTool = tool({
    description:
      "Create a new goal, ONLY after you have proposed the breakdown (milestones) to the user in your reply and they explicitly confirmed it. Never call this on the first message about a goal — describe the plan first and wait for confirmation.",
    inputSchema: z.object({
      title: z.string(),
      description: z.string().optional(),
      category: z.enum(["academic", "skill", "project", "personal", "other"]).default("other"),
      priority: z.enum(["high", "medium", "low"]).default("medium"),
      target_date: z.string().optional().describe("YYYY-MM-DD"),
      milestones: z
        .array(z.object({ title: z.string(), target_date: z.string().optional().describe("YYYY-MM-DD") }))
        .optional()
        .describe("The confirmed milestone breakdown, in order"),
    }),
    execute: async (args) =>
      dedupedWrite("create_goal", args, async () => {
        const { title, description, category, priority, target_date, milestones } = args;
        const goal = await prisma.goal.create({
          data: {
            userId,
            title,
            description: description ?? null,
            category,
            priority,
            targetDate: target_date ? new Date(target_date) : null,
            milestones: milestones?.length
              ? { create: milestones.map((m, i) => ({ userId, title: m.title, targetDate: m.target_date ? new Date(m.target_date) : null, order: i })) }
              : undefined,
          },
          include: { milestones: true },
        });
        return { ok: true, goalId: goal.id, title: goal.title, milestoneCount: goal.milestones.length };
      }),
  });

  const updateGoalTool = tool({
    description: "Update a goal's status, priority, or target date. The goalId MUST come from a prior get_goals call — never guess an id.",
    inputSchema: z.object({
      goalId: z.number(),
      status: z.enum(["active", "completed", "abandoned"]).optional(),
      priority: z.enum(["high", "medium", "low"]).optional(),
      target_date: z.string().optional().describe("YYYY-MM-DD"),
    }),
    execute: async (args) =>
      dedupedWrite("update_goal", args, async () => {
        const { goalId, status, priority, target_date } = args;
        const existing = await prisma.goal.findFirst({ where: { id: goalId, userId } });
        if (!existing) return { ok: false, error: "No goal with that id exists." };
        const updated = await prisma.goal.update({
          where: { id: goalId },
          data: {
            ...(status ? { status } : {}),
            ...(priority ? { priority } : {}),
            ...(target_date !== undefined ? { targetDate: target_date ? new Date(target_date) : null } : {}),
          },
        });
        return { ok: true, title: updated.title, status: updated.status };
      }),
  });

  const createMilestoneTool = tool({
    description: "Add a milestone to an existing goal. The goalId MUST come from a prior get_goals call — never guess an id.",
    inputSchema: z.object({ goalId: z.number(), title: z.string(), target_date: z.string().optional().describe("YYYY-MM-DD") }),
    execute: async (args) =>
      dedupedWrite("create_milestone", args, async () => {
        const { goalId, title, target_date } = args;
        const goal = await prisma.goal.findFirst({ where: { id: goalId, userId } });
        if (!goal) return { ok: false, error: "No goal with that id exists." };
        const existingMax = await prisma.milestone.aggregate({ where: { goalId }, _max: { order: true } });
        const milestone = await prisma.milestone.create({
          data: { userId, goalId, title, targetDate: target_date ? new Date(target_date) : null, order: (existingMax._max.order ?? -1) + 1 },
        });
        return { ok: true, milestoneId: milestone.id, title: milestone.title };
      }),
  });

  // --- Phase 2: Daily planning ---------------------------------------------

  const getDailyPlanTool = tool({
    description: "Get today's current task order/plan (no time budget involved) — the existing priority-based suggestion.",
    inputSchema: z.object({}),
    execute: async () => suggestOrder(await openTasksToday(userId)),
  });

  const proposeDailyPlanTool = tool({
    description:
      "Propose a realistic schedule for today's open tasks within a given time budget (minutes). Read-only — does NOT save anything. Show the full proposal to the user and get explicit confirmation before calling save_confirmed_plan.",
    inputSchema: z.object({ available_minutes: z.number().min(1) }),
    execute: async ({ available_minutes }) => {
      const now = new Date();
      const plan = proposeDailyPlan(await openTasksToday(userId), available_minutes, now.getHours() * 60 + now.getMinutes());
      return plan;
    },
  });

  const saveConfirmedPlanTool = tool({
    description:
      "Apply a daily plan the user has EXPLICITLY confirmed. task_order MUST be real task ids from a prior propose_daily_plan or get_daily_plan call, in the confirmed order — never invent ids.",
    inputSchema: z.object({ task_order: z.array(z.number()).describe("Task ids in the confirmed order") }),
    execute: async (args) =>
      dedupedWrite("save_confirmed_plan", args, async () => {
        const { task_order } = args;
        const real = await prisma.dailyTask.findMany({ where: { id: { in: task_order }, userId }, select: { id: true } });
        const realIds = new Set(real.map((t) => t.id));
        const invalid = task_order.filter((id) => !realIds.has(id));
        if (invalid.length > 0) return { ok: false, error: `These task ids don't exist: ${invalid.join(", ")}` };

        await prisma.$transaction(
          task_order.map((id, order) => prisma.dailyTask.update({ where: { id }, data: { order } })),
          { maxWait: 10_000, timeout: 20_000 },
        );
        return { ok: true, appliedCount: task_order.length };
      }),
  });

  // --- Phase 2: Task orchestration -----------------------------------------

  const getTaskDependenciesTool = tool({
    description: "Get what a task depends on (must finish first) and what it blocks. The taskId MUST come from a prior get_tasks call.",
    inputSchema: z.object({ taskId: z.number() }),
    execute: async ({ taskId }) => {
      const task = await prisma.dailyTask.findFirst({
        where: { id: taskId, userId },
        include: { dependsOnTask: { select: { id: true, title: true, status: true } }, blockedTasks: { select: { id: true, title: true, status: true } } },
      });
      if (!task) return { ok: false, error: "No task with that id exists." };
      return { ok: true, dependsOn: task.dependsOnTask, blocks: task.blockedTasks };
    },
  });

  const updateTaskPriorityTool = tool({
    description: "Change a task's priority. The taskId MUST come from a prior get_tasks call — never guess an id.",
    inputSchema: z.object({ taskId: z.number(), priority: z.enum(["high", "medium", "low"]) }),
    execute: async (args) =>
      dedupedWrite("update_task_priority", args, async () => {
        const task = await prisma.dailyTask.findFirst({ where: { id: args.taskId, userId } });
        if (!task) return { ok: false, error: "No task with that id exists." };
        const updated = await prisma.dailyTask.update({ where: { id: args.taskId }, data: { priority: args.priority } });
        return { ok: true, title: updated.title, priority: updated.priority };
      }),
  });

  const getUpcomingDeadlinesTool = tool({
    description: "Get a unified view of real upcoming deadlines: tasks with a due time, scheduled reminders, and goal/milestone target dates. Never invents a deadline that isn't actually stored.",
    inputSchema: z.object({ withinDays: z.number().min(1).max(90).default(14) }),
    execute: async ({ withinDays }) => {
      return getUpcomingDeadlines(userId, withinDays);
    },
  });

  // --- Personal Intelligence Graph -------------------------------------------

  const getConnectionsTool = tool({
    description:
      "Get real, already-known connections between one of the user's goals/subjects/memories/tasks/milestones/interests and the rest of their saved data (e.g. which subject a goal relates to, or what a saved memory connects to). Every connection returned was either stated by the user or found by a deterministic text match — never invented. Use this before claiming two things of the user's are related.",
    inputSchema: z.object({
      entityType: z.enum(ENTITY_TYPES as unknown as [EntityType, ...EntityType[]]).describe("Which kind of entity to look up connections for."),
      entityId: z.number().describe("Real id of that entity — e.g. a goalId from get_goals. Never guess an id."),
    }),
    execute: async ({ entityType, entityId }) => {
      const edges = await getRelevantConnections(userId, entityType, entityId);
      return {
        connections: edges.map((e) => ({
          from: `${e.source.type}:${e.source.label}`,
          to: `${e.target.type}:${e.target.label}`,
          relation: e.relation,
          reason: e.reason,
          confirmedByUser: e.linkSource === "user_explicit" || e.status === "confirmed",
        })),
      };
    },
  });

  // --- General intelligence utilities ---------------------------------------

  const verifyCalculationTool = tool({
    description:
      "Deterministically evaluate a numeric arithmetic expression/formula (any maths or science calculation, not just academic questions) — use this to double-check your own arithmetic before stating a final number, especially for anything beyond trivial mental math. Supports + - * / ^, parentheses, sqrt(), and named variables via 'givens' (pi and g=9.8 are built in). Returns null if the expression can't be parsed — in that case, work it out yourself and say the result is unverified rather than claiming it was checked.",
    inputSchema: z.object({
      expression: z.string().describe("A plain arithmetic expression using the variable names in givens, e.g. 'sqrt(2*g*h)' or '(17*23)'."),
      givens: z.array(z.object({ name: z.string(), value: z.number() })).optional().describe("Named values used in the expression, e.g. [{name:'h',value:20}]."),
    }),
    execute: async ({ expression, givens }) => {
      const givensMap = Object.fromEntries((givens ?? []).map((g) => [g.name, g.value]));
      const result = evaluateFormula(expression, givensMap);
      return result === null
        ? { ok: false, message: "Could not parse/evaluate this expression deterministically — treat your own answer as unverified." }
        : { ok: true, result };
    },
  });

  // --- Phase 3: Academic Intelligence ---------------------------------------
  // All ten tools below only ever read/write this user's own academic
  // records (subjectId/chapterId/topicId ownership is enforced inside the
  // shared lib functions they call) and never fabricate a mark, mastery
  // level, or weak-topic verdict — every number comes from real saved
  // Subject/Chapter/Topic/Assessment/TestScore/Mistake rows.

  const getAcademicProfileTool = tool({
    description: "Get the user's academic profile: grade, curriculum, exam system, target exam, and their saved subjects. Call this before answering any question about what the user is studying.",
    inputSchema: z.object({}),
    execute: async () => {
      const settings = await prisma.settings.findUnique({ where: { userId } });
      const subjects = await prisma.subject.findMany({ where: { userId, confirmed: true }, select: { id: true, name: true, difficulty: true, priorityToImprove: true } });
      return {
        grade: settings?.grade ?? null,
        curriculum: settings?.curriculum ?? null,
        examSystem: settings?.examSystem ?? null,
        targetExam: settings?.targetExam ?? null,
        subjects: subjects.map((s) => ({ id: s.id, name: s.name, difficulty: s.difficulty, priorityToImprove: s.priorityToImprove })),
      };
    },
  });

  const getSubjectProgressTool = tool({
    description: "Get real syllabus completion percentage for one subject (or all subjects if subjectId is omitted), based on actual chapter/topic completion status — never estimated.",
    inputSchema: z.object({ subjectId: z.number().optional().describe("Real subject id from get_academic_profile — omit for all subjects.") }),
    execute: async ({ subjectId }) => {
      const subjects = await prisma.subject.findMany({
        where: subjectId ? { id: subjectId, userId } : { userId, confirmed: true },
        include: { chapters: { include: { topics: true } } },
      });
      return {
        subjects: subjects.map((s) => {
          const totalChapters = s.chapters.length;
          const completedChapters = s.chapters.filter((c) => c.status === "completed").length;
          const totalTopics = s.chapters.flatMap((c) => c.topics).length;
          const completedTopics = s.chapters.flatMap((c) => c.topics).filter((t) => t.status === "completed").length;
          return {
            id: s.id,
            name: s.name,
            chapterCompletionPct: totalChapters > 0 ? Math.round((completedChapters / totalChapters) * 100) : null,
            topicCompletionPct: totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : null,
          };
        }),
      };
    },
  });

  const getWeakTopicsTool = tool({
    description: "Get topics/chapters flagged weak or strong from REAL assessment/test evidence — never guess which topics are weak. Use before recommending what to study.",
    inputSchema: z.object({ subjectId: z.number().optional() }),
    execute: async ({ subjectId }) => {
      const nodes = await computeWeaknessAnalysis(userId, subjectId);
      return {
        weak: nodes.filter((n) => n.status === "weak").map((n) => ({ subject: n.subjectName, chapter: n.chapterName, topic: n.topicName, accuracy: n.accuracy, testScoreAvg: n.testScoreAvg })),
        strong: nodes.filter((n) => n.status === "strong").map((n) => ({ subject: n.subjectName, chapter: n.chapterName, topic: n.topicName })),
        insufficientDataCount: nodes.filter((n) => n.status === "insufficient_data").length,
      };
    },
  });

  const getTopicMasteryTool = tool({
    description: "Get each topic/chapter's real mastery state: not_started, learning, practising, needs_revision, developing, or mastered — computed from actual evidence, never guessed. 'mastered' requires repeated strong evidence, not a single good attempt.",
    inputSchema: z.object({ subjectId: z.number().optional() }),
    execute: async ({ subjectId }) => {
      const nodes = await computeTopicMastery(userId, subjectId);
      return { topics: nodes.map((n) => ({ subject: n.subjectName, chapter: n.chapterName, topic: n.topicName, status: n.status })) };
    },
  });

  const getStudyRecommendationsTool = tool({
    description: "Get what to study next, ranked by real urgency (weak topics near an exam date first). Never invent a recommendation not backed by real data.",
    inputSchema: z.object({ limit: z.number().min(1).max(10).default(3) }),
    execute: async ({ limit }) => computeStudyRecommendations(userId, limit),
  });

  const getMistakesTool = tool({
    description: "Get the user's logged mistakes from past assessment answers, optionally filtered by subject or resolved/unresolved status. Use this to recommend repeat practice on things they've actually gotten wrong before — never invent a past mistake.",
    inputSchema: z.object({
      subjectId: z.number().optional(),
      status: z.enum(["unresolved", "resolved", "all"]).default("unresolved"),
    }),
    execute: async ({ subjectId, status }) => {
      const mistakes = await getMistakes(userId, { subjectId, status: status === "all" ? undefined : status });
      return {
        mistakes: mistakes.slice(0, 20).map((m) => ({
          id: m.id,
          subject: m.subject.name,
          topic: m.topic?.name ?? null,
          category: m.category,
          reviewStatus: m.reviewStatus,
          occurrences: m.occurrences,
          explanation: m.explanation,
          notes: m.notes,
        })),
      };
    },
  });

  const getMistakeBasedRevisionTool = tool({
    description: "Get subjects/topics to revise based on the user's REAL unresolved mistakes, ranked by how often each was gotten wrong. Never invent a revision suggestion not backed by a real unresolved mistake.",
    inputSchema: z.object({ limit: z.number().min(1).max(10).default(5) }),
    execute: async ({ limit }) => ({ recommendations: await recommendRevisionFromMistakes(userId, limit) }),
  });

  const getUpcomingExamsTool = tool({
    description: "Get the user's real upcoming exam/term dates. Never invent an exam date.",
    inputSchema: z.object({ withinDays: z.number().min(1).max(365).default(90) }),
    execute: async ({ withinDays }) => {
      const now = new Date();
      const horizon = new Date(now.getTime() + withinDays * 86_400_000);
      const terms = await prisma.term.findMany({
        where: { userId, examDate: { not: null, gte: now, lte: horizon } },
        orderBy: { examDate: "asc" },
        select: { name: true, examDate: true, syllabusCoverage: true },
      });
      return { exams: terms.map((t) => ({ name: t.name, examDate: t.examDate!.toISOString().slice(0, 10), syllabusCoverage: t.syllabusCoverage })) };
    },
  });

  const getAssessmentResultsTool = tool({
    description: "Get a summary of the user's real completed assessment/test results — count and average score, optionally per subject. Never invent a score or mark.",
    inputSchema: z.object({ subjectId: z.number().optional() }),
    execute: async ({ subjectId }) => {
      const assessments = await prisma.assessment.findMany({
        where: { userId, status: "completed", subjectId },
        select: { scorePercent: true, kind: true, subject: { select: { name: true } }, completedAt: true },
        orderBy: { completedAt: "desc" },
        take: 20,
      });
      const withScore = assessments.filter((a) => a.scorePercent !== null);
      const avg = withScore.length ? Math.round(withScore.reduce((s, a) => s + (a.scorePercent ?? 0), 0) / withScore.length) : null;
      return {
        count: assessments.length,
        averageScorePercent: avg,
        recent: assessments.slice(0, 5).map((a) => ({ subject: a.subject.name, kind: a.kind, scorePercent: a.scorePercent, completedAt: a.completedAt?.toISOString() ?? null })),
      };
    },
  });

  const generatePracticeQuestionsTool = tool({
    description:
      "Generate a short, real practice assessment (with verified answers) for a subject/chapter/topic the user actually has saved — reversible, the user can skip or retake it. The subjectId MUST come from get_academic_profile or get_subject_progress — never guess one.",
    inputSchema: z.object({
      subjectId: z.number(),
      chapterId: z.number().optional().describe("Real chapter id — omit to cover the whole subject."),
      topicId: z.number().optional().describe("Real topic id — omit to cover the whole chapter."),
      kind: z.enum(["diagnostic", "practice"]).default("practice"),
      count: z.number().min(1).max(10).default(5),
    }),
    execute: async (args) =>
      dedupedWrite("generate_practice_questions", args, async () => {
        const result = await generateAssessmentForUser(userId, args);
        if (!result.ok) return { ok: false, error: result.error };
        return {
          ok: true,
          assessmentId: result.assessment.id,
          subjectName: result.subjectName,
          questionCount: result.assessment.questions.length,
          message: "A new practice assessment was created — tell the user to find it in the Academics tab to answer it (you cannot show question text/answers here).",
        };
      }),
  });

  const createRevisionPlanTool = tool({
    description:
      "Generate a revision plan for the next few days from the user's real weak topics and upcoming exam dates — reversible, items appear in their study plan where they can edit/skip them. Only call this after the user has asked for a revision/study plan, not proactively.",
    inputSchema: z.object({
      rangeDays: z.number().min(1).max(31).default(7),
      goalId: z.number().optional().describe("Real goal id from get_goals, if this revision plan should count toward an existing goal."),
    }),
    execute: async (args) =>
      dedupedWrite("create_revision_plan", args, async () => {
        const result = await generateStudyPlan(userId, args.rangeDays, { goalId: args.goalId });
        return { ok: true, itemsCreated: result.created };
      }),
  });

  // --- Project Mentor ---------------------------------------------------
  // Read tools run directly. Mutating tools follow the SAME established
  // rule as create_goal above: create_project requires the user to have
  // seen and confirmed a proposed plan first; status transitions to
  // "completed"/"archived" must be stated and confirmed before calling.
  // There is deliberately no delete tool for any project entity — matching
  // the rest of this file's "no delete tool" rule — and no filesystem,
  // shell, GitHub, or deployment access of any kind.

  const getProjectsTool = tool({
    description: "Get the user's real projects with REAL progress computed from their actual tasks — never estimate progress yourself. progress.percent is null when a project has zero tasks.",
    inputSchema: z.object({ status: z.enum([...PROJECT_STATUSES] as [ProjectStatus, ...ProjectStatus[]]).optional().describe("Omit for all statuses.") }),
    execute: async ({ status }) => {
      const projects = await getProjectsWithProgress(userId, status);
      return {
        projects: projects.map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          status: p.status,
          progress: p.progress,
          blockedTaskCount: p.blockedTaskCount,
          milestoneCount: p.milestoneCount,
          daysSinceActivity: p.daysSinceActivity,
          needsAttention: p.isStale,
        })),
      };
    },
  });

  const getProjectDetailsTool = tool({
    description: "Get full real detail for one project: milestones, tasks, notes, and real progress. The projectId MUST come from a prior get_projects call.",
    inputSchema: z.object({ projectId: z.number() }),
    execute: async ({ projectId }) => {
      const project = await getProjectDetails(userId, projectId);
      if (!project) return { ok: false, error: "No project with that id exists." };
      return {
        ok: true,
        name: project.name,
        description: project.description,
        category: project.category,
        technologies: project.technologies,
        objective: project.objective,
        expectedOutcome: project.expectedOutcome,
        status: project.status,
        progress: project.progress,
        milestones: project.milestones.map((m) => ({ id: m.id, title: m.title, status: m.status, targetDate: m.targetDate?.toISOString().slice(0, 10) ?? null, taskCount: m.tasks.length })),
        unassignedTasks: project.tasks.map((t) => ({ id: t.id, title: t.title, status: t.status, priority: t.priority })),
        notes: project.notes.map((n) => ({ id: n.id, kind: n.kind, title: n.title, content: n.content })),
      };
    },
  });

  const getProjectProgressTool = tool({
    description: "Get a project's real progress breakdown by milestone plus any currently blocked tasks and why. Never invents a blocker or percentage.",
    inputSchema: z.object({ projectId: z.number() }),
    execute: async ({ projectId }) => {
      const report = await buildProjectReport(userId, projectId);
      if (!report) return { ok: false, error: "No project with that id exists." };
      return { ok: true, project: report.project, milestones: report.milestones, blockedTasks: report.blockedTasks };
    },
  });

  const getProjectHistoryTool = tool({
    description: "Get a project's real technical history: decisions, architecture notes, known issues, and most recently changed items. Never invents a past decision.",
    inputSchema: z.object({ projectId: z.number() }),
    execute: async ({ projectId }) => {
      const report = await buildProjectReport(userId, projectId);
      if (!report) return { ok: false, error: "No project with that id exists." };
      return { ok: true, notesByKind: report.notesByKind, recentChanges: report.recentChanges };
    },
  });

  const getProjectRecommendationsTool = tool({
    description: "Get the real next useful task to work on, for one project or across all active projects — ranked by actual milestone/task order, never invented. Returns nothing for a project with no actionable (non-blocked, non-completed) task.",
    inputSchema: z.object({ projectId: z.number().optional().describe("Omit to get a recommendation across all active projects.") }),
    execute: async ({ projectId }) => ({ recommendations: await getProjectRecommendations(userId, projectId) }),
  });

  const createProjectTool = tool({
    description:
      "Create a new project, ONLY after you have proposed the objective/milestone breakdown to the user in your reply and they explicitly confirmed it. Never call this on the first message about a project idea — describe the plan first and wait for confirmation. Reversible — the project can be edited, paused, or archived later, never silently deleted.",
    inputSchema: z.object({
      name: z.string(),
      description: z.string().optional(),
      category: z.string().optional().describe("Free text, e.g. 'AI application', 'website'"),
      technologies: z.string().optional().describe("Comma-separated, e.g. 'Python, FastAPI, Postgres'"),
      objective: z.string().optional(),
      expectedOutcome: z.string().optional(),
      target_date: z.string().optional().describe("YYYY-MM-DD"),
      milestones: z.array(z.object({ title: z.string(), target_date: z.string().optional().describe("YYYY-MM-DD") })).optional().describe("The confirmed milestone breakdown, in order"),
    }),
    execute: async (args) =>
      dedupedWrite("create_project", args, async () => {
        const project = await createProject(userId, {
          name: args.name,
          description: args.description,
          category: args.category,
          technologies: args.technologies,
          objective: args.objective,
          expectedOutcome: args.expectedOutcome,
          targetDate: args.target_date ? new Date(args.target_date) : undefined,
          milestones: args.milestones?.map((m) => ({ title: m.title, targetDate: m.target_date ? new Date(m.target_date) : undefined })),
        });
        return { ok: true, projectId: project.id, name: project.name, milestoneCount: project.milestones.length };
      }),
  });

  const updateProjectTool = tool({
    description:
      "Update a project's status, description, technologies, or target date. The projectId MUST come from a prior get_projects call. Changing status to 'completed' or 'archived' is a meaningful state change — only call with one of those after the user has clearly said they want that change, not as a guess.",
    inputSchema: z.object({
      projectId: z.number(),
      status: z.enum([...PROJECT_STATUSES] as [ProjectStatus, ...ProjectStatus[]]).optional(),
      description: z.string().optional(),
      technologies: z.string().optional(),
      objective: z.string().optional(),
      expectedOutcome: z.string().optional(),
      target_date: z.string().optional().describe("YYYY-MM-DD"),
    }),
    execute: async (args) =>
      dedupedWrite("update_project", args, async () => {
        const { projectId, target_date, ...rest } = args;
        const result = await updateProject(userId, projectId, { ...rest, ...(target_date !== undefined ? { targetDate: target_date ? new Date(target_date) : null } : {}) });
        if (!result.ok) return { ok: false, error: result.error };
        return { ok: true, name: result.project.name, status: result.project.status };
      }),
  });

  const createProjectMilestoneTool = tool({
    description: "Add a milestone to an existing project. The projectId MUST come from a prior get_projects call — never guess an id.",
    inputSchema: z.object({ projectId: z.number(), title: z.string(), description: z.string().optional(), target_date: z.string().optional().describe("YYYY-MM-DD") }),
    execute: async (args) =>
      dedupedWrite("create_project_milestone", args, async () => {
        const result = await createProjectMilestone(userId, args.projectId, {
          title: args.title,
          description: args.description,
          targetDate: args.target_date ? new Date(args.target_date) : undefined,
        });
        if (!result.ok) return { ok: false, error: result.error };
        return { ok: true, milestoneId: result.milestone.id, title: result.milestone.title };
      }),
  });

  const updateProjectMilestoneTool = tool({
    description: "Update a project milestone's status/title/target date. The projectId and milestoneId MUST come from a prior get_project_details call.",
    inputSchema: z.object({
      projectId: z.number(),
      milestoneId: z.number(),
      status: z.enum([...MILESTONE_STATUSES] as [ProjectMilestoneStatus, ...ProjectMilestoneStatus[]]).optional(),
      title: z.string().optional(),
      target_date: z.string().optional().describe("YYYY-MM-DD"),
    }),
    execute: async (args) =>
      dedupedWrite("update_project_milestone", args, async () => {
        const { projectId, milestoneId, target_date, ...rest } = args;
        const result = await updateProjectMilestone(userId, projectId, milestoneId, {
          ...rest,
          ...(target_date !== undefined ? { targetDate: target_date ? new Date(target_date) : null } : {}),
        });
        if (!result.ok) return { ok: false, error: result.error };
        return { ok: true, title: result.milestone.title, status: result.milestone.status };
      }),
  });

  const createProjectTaskTool = tool({
    description:
      "Create a new task on a project, optionally under a milestone. Reversible — the user can edit it later. The projectId/milestoneId/dependsOnTaskId MUST come from a prior get_projects/get_project_details call.",
    inputSchema: z.object({
      projectId: z.number(),
      title: z.string(),
      description: z.string().optional(),
      milestoneId: z.number().optional(),
      priority: z.enum([...TASK_PRIORITIES] as [ProjectTaskPriority, ...ProjectTaskPriority[]]).default("medium"),
      dependsOnTaskId: z.number().optional().describe("Real task id this one can't start until, if applicable."),
    }),
    execute: async (args) =>
      dedupedWrite("create_project_task", args, async () => {
        const { projectId, ...rest } = args;
        const result = await createProjectTask(userId, projectId, rest);
        if (!result.ok) return { ok: false, error: result.error };
        return { ok: true, taskId: result.task.id, title: result.task.title };
      }),
  });

  const updateProjectTaskTool = tool({
    description: "Update a project task's status (e.g. mark in_progress/blocked/completed), priority, or blocked reason. The taskId MUST come from a prior get_project_details call.",
    inputSchema: z.object({
      taskId: z.number(),
      status: z.enum([...TASK_STATUSES] as [ProjectTaskStatus, ...ProjectTaskStatus[]]).optional(),
      priority: z.enum([...TASK_PRIORITIES] as [ProjectTaskPriority, ...ProjectTaskPriority[]]).optional(),
      blocked_reason: z.string().optional().describe("Required context when setting status to 'blocked' — never invent a reason yourself."),
    }),
    execute: async (args) =>
      dedupedWrite("update_project_task", args, async () => {
        const result = await updateProjectTask(userId, args.taskId, { status: args.status, priority: args.priority, blockedReason: args.blocked_reason });
        if (!result.ok) return { ok: false, error: result.error };
        return { ok: true, title: result.task.title, status: result.task.status };
      }),
  });

  const addProjectNoteTool = tool({
    description:
      "Record a technical decision, architecture note, known issue, or general note on a project — this is the project's persistent memory across conversations. Only save something the user actually stated or that you both just discussed, never a fabricated decision.",
    inputSchema: z.object({
      projectId: z.number(),
      kind: z.enum([...NOTE_KINDS] as [ProjectNoteKind, ...ProjectNoteKind[]]).default("general"),
      title: z.string(),
      content: z.string(),
    }),
    execute: async (args) =>
      dedupedWrite("add_project_note", args, async () => {
        const { projectId, ...rest } = args;
        const result = await createProjectNote(userId, projectId, rest);
        if (!result.ok) return { ok: false, error: result.error };
        return { ok: true, noteId: result.note.id, title: result.note.title };
      }),
  });

  // --- Knowledge Studio -------------------------------------------------
  // Read-only — there is no upload tool (the user picks files through the
  // UI, never the model) and no delete tool, same rule as everywhere else
  // in this file.

  const getDocumentsTool = tool({
    description: "Get the user's real uploaded documents (Knowledge Studio library) with their processing status. Call this before claiming a document exists or has finished processing.",
    inputSchema: z.object({ status: z.enum(["processing", "ready", "failed"]).optional() }),
    execute: async ({ status }) => {
      const documents = await prisma.document.findMany({
        where: { userId, archived: false, ...(status ? { status } : {}) },
        orderBy: { createdAt: "desc" },
        select: { id: true, fileName: true, status: true, error: true, pageCount: true, createdAt: true },
        take: 30,
      });
      return { documents: documents.map((d) => ({ ...d, createdAt: d.createdAt.toISOString() })) };
    },
  });

  const searchDocumentsTool = tool({
    description:
      "Search the user's real uploaded documents for passages relevant to a query, with document name + page number citations for every result. Use this before answering any question about uploaded files, summarizing them, or comparing them — never invent document content or a citation. If results are empty, say plainly that nothing relevant was found rather than guessing.",
    inputSchema: z.object({
      query: z.string(),
      documentId: z.number().optional().describe("Real document id from get_documents — omit to search across all the user's ready documents."),
      limit: z.number().min(1).max(15).default(8),
    }),
    execute: async ({ query, documentId, limit }) => {
      const result = await searchDocuments(userId, query, { documentId, limit });
      return {
        mode: result.mode,
        note: result.mode === "keyword" ? "Keyword match used (semantic search isn't configured right now) — results are less precise." : "Semantic match used.",
        results: result.results,
      };
    },
  });

  const getDocumentChunksTool = tool({
    description:
      "Get a real document's content in order (sequential chunks, each with its real page number), for summarizing or comparing a whole document rather than just the top search matches. The documentId MUST come from a prior get_documents call.",
    inputSchema: z.object({ documentId: z.number(), maxChunks: z.number().min(1).max(30).default(15) }),
    execute: async ({ documentId, maxChunks }) => {
      const document = await prisma.document.findFirst({ where: { id: documentId, userId } });
      if (!document) return { ok: false, error: "No document with that id exists." };
      if (document.status !== "ready") return { ok: false, error: `This document's status is "${document.status}", not ready — it hasn't been fully processed.` };
      const chunks = await prisma.documentChunk.findMany({ where: { documentId, userId }, orderBy: { order: "asc" }, take: maxChunks, select: { pageNumber: true, order: true, text: true } });
      return { ok: true, fileName: document.fileName, pageCount: document.pageCount, chunks };
    },
  });

  // --- Location Intelligence ----------------------------------------------
  // All read-only, all real/free data sources (Open-Meteo, OpenStreetMap
  // Nominatim/Overpass, Google News RSS) — never a fabricated place,
  // distance, or headline. Raw lat/lon are used internally here but never
  // echoed back verbatim in a tool's text result.

  const getLocationTool = tool({
    description: "Get the user's saved location (place label only, never raw coordinates) and whether precise location is set. Call this before answering any location-dependent question.",
    inputSchema: z.object({}),
    execute: async () => {
      const settings = await prisma.settings.findUnique({ where: { userId } });
      return {
        hasLocation: Boolean(settings?.latitude && settings?.longitude),
        locationLabel: settings?.locationLabel ?? null,
        timezone: settings?.timezone ?? null,
      };
    },
  });

  const getLocalWeatherTool = tool({
    description: "Get the user's REAL current weather and 5-day forecast from their saved location (Open-Meteo). Never invent a temperature or forecast. If no location is set, say so and ask for a city.",
    inputSchema: z.object({}),
    execute: async () => {
      const settings = await prisma.settings.findUnique({ where: { userId } });
      if (!settings?.latitude || !settings?.longitude) return { ok: false, error: "No location is set for this user yet." };
      try {
        const url = new URL("https://api.open-meteo.com/v1/forecast");
        url.searchParams.set("latitude", String(settings.latitude));
        url.searchParams.set("longitude", String(settings.longitude));
        url.searchParams.set("current", "temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m");
        url.searchParams.set("daily", "temperature_2m_max,temperature_2m_min,weather_code");
        url.searchParams.set("timezone", "auto");
        url.searchParams.set("forecast_days", "5");
        const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
        if (!res.ok) return { ok: false, error: "Weather service didn't respond — say it's temporarily unavailable rather than guessing." };
        const data = await res.json();
        return {
          ok: true,
          locationLabel: settings.locationLabel,
          currentTemperatureC: data.current.temperature_2m,
          currentConditions: describeWeatherCode(data.current.weather_code),
          humidityPercent: data.current.relative_humidity_2m,
          windSpeedKmh: data.current.wind_speed_10m,
          forecast: data.daily.time.map((date: string, i: number) => ({
            date,
            highC: data.daily.temperature_2m_max[i],
            lowC: data.daily.temperature_2m_min[i],
            conditions: describeWeatherCode(data.daily.weather_code[i]),
          })),
        };
      } catch {
        return { ok: false, error: "Couldn't reach the weather service right now." };
      }
    },
  });

  const getNearbyPlacesTool = tool({
    description: "Find REAL nearby schools, libraries, hospitals, shops, restaurants, or parks (OpenStreetMap) within 5km of the user's saved location, with real distances. Returns an empty list rather than inventing a place when nothing is found.",
    inputSchema: z.object({ category: z.enum(NEARBY_CATEGORIES as unknown as [NearbyCategory, ...NearbyCategory[]]) }),
    execute: async ({ category }) => {
      const settings = await prisma.settings.findUnique({ where: { userId } });
      if (!settings?.latitude || !settings?.longitude) return { ok: false, error: "No location is set for this user yet." };
      const places = await nearbyPlaces(settings.latitude, settings.longitude, category);
      return { ok: true, places };
    },
  });

  const getLocalNewsTool = tool({
    description: "Get REAL recent news headlines for the user's saved area (Google News RSS, scoped to their location label). Never invent a headline. Returns an empty list if no location is set or the lookup fails.",
    inputSchema: z.object({}),
    execute: async () => {
      const settings = await prisma.settings.findUnique({ where: { userId } });
      if (!settings?.locationLabel) return { ok: false, error: "No location is set for this user yet." };
      const items = await localNews(settings.locationLabel);
      return { ok: true, locationLabel: settings.locationLabel, items };
    },
  });

  const getDistanceToTool = tool({
    description:
      "Get the REAL approximate straight-line distance (never driving time/directions — say so if asked) from the user's saved location to a named place, by geocoding the place name. Returns found:false rather than guessing when the place can't be resolved.",
    inputSchema: z.object({ placeName: z.string() }),
    execute: async ({ placeName }) => {
      const settings = await prisma.settings.findUnique({ where: { userId } });
      if (!settings?.latitude || !settings?.longitude) return { ok: false, error: "No location is set for this user yet." };
      const target = await forwardGeocode(placeName);
      if (!target) return { ok: true, found: false, message: `Couldn't find a real location matching "${placeName}".` };
      const distanceKm = Math.round(haversineKm(settings.latitude, settings.longitude, target.lat, target.lon) * 10) / 10;
      return { ok: true, found: true, place: target.label, distanceKm, note: "Approximate straight-line distance, not driving distance." };
    },
  });

  // --- Daily Intelligence Briefing ---------------------------------------

  const getDailyBriefingTool = tool({
    description: "Get the user's real daily briefing: today's priorities, upcoming deadlines, goal/project progress, knowledge library status, weather (if location is set), and one real recommendation. Every figure is pulled from saved data — never fabricate a section that's empty.",
    inputSchema: z.object({}),
    execute: async () => buildDailyBriefing(userId),
  });

  // --- Adaptive Focus Intelligence ----------------------------------------
  // Supportive framing only — never describe a short/stopped/abandoned
  // session as a failure.

  const startFocusSessionTool = tool({
    description: "Start a real timed focus session for the user, optionally linked to a task. Only one session can be active at a time.",
    inputSchema: z.object({
      plannedMinutes: z.number().min(1).max(240),
      taskId: z.number().optional().describe("Real DailyTask id from get_tasks, if this session is for a personal task."),
      projectTaskId: z.number().optional().describe("Real ProjectTask id from get_project_details, if this session is for a project task."),
    }),
    execute: async (args) =>
      dedupedWrite("start_focus_session", args, async () => {
        const result = await startFocusSession(userId, args);
        if (!result.ok) return { ok: false, error: result.error };
        return { ok: true, ...result.session };
      }),
  });

  const endFocusSessionTool = tool({
    description: "End the user's real active focus session. status 'completed' means they finished the work, 'stopped' means they ended it early — neither is judged, both are just recorded honestly.",
    inputSchema: z.object({
      sessionId: z.number(),
      status: z.enum(["completed", "stopped"]),
      distractionNotes: z.string().optional().describe("The user's own note about what distracted them, if they mentioned one — never invent one."),
    }),
    execute: async (args) =>
      dedupedWrite("end_focus_session", args, async () => {
        const result = await endFocusSession(userId, args.sessionId, { status: args.status, distractionNotes: args.distractionNotes });
        if (!result.ok) return { ok: false, error: result.error };
        return { ok: true, actualMinutes: result.actualMinutes };
      }),
  });

  const getFocusProgressTool = tool({
    description: "Get the user's real focus-session totals for today and this week — supportive context only, never a basis for criticism.",
    inputSchema: z.object({}),
    execute: async () => getFocusProgress(userId),
  });

  // --- Personal Decision Assistant ----------------------------------------
  // save_decision records the REAL exchange after you've already walked
  // through the decision method in your reply — it never generates the
  // reasoning itself. finalChoice is set only via update_decision, only
  // when the user actually says what they chose.

  const saveDecisionTool = tool({
    description: "Save a record of a decision-support conversation you just had with the user: the real question, the real options considered, and your recommendation (always framed as advice, never fact). Reversible — just a personal record.",
    inputSchema: z.object({
      question: z.string(),
      options: z.array(z.string()).min(1),
      prioritiesConsidered: z.string().optional(),
      recommendation: z.string().optional(),
      missingInfo: z.string().optional().describe("What information was missing or assumed, if anything."),
    }),
    execute: async (args) =>
      dedupedWrite("save_decision", args, async () => {
        const decision = await createDecision(userId, args);
        return { ok: true, decisionId: decision.id };
      }),
  });

  const getDecisionsTool = tool({
    description: "Get the user's real past decision records, optionally filtered by status. The decisionId from here can be used with update_decision.",
    inputSchema: z.object({ status: z.enum(["open", "decided"]).optional() }),
    execute: async ({ status }) => ({ decisions: await getDecisions(userId, status) }),
  });

  const getDecisionDetailsTool = tool({
    description: "Get full detail on one real past decision record. The decisionId MUST come from a prior get_decisions call.",
    inputSchema: z.object({ decisionId: z.number() }),
    execute: async ({ decisionId }) => {
      const decision = await getDecisionDetails(userId, decisionId);
      if (!decision) return { ok: false, error: "No decision with that id exists." };
      return { ok: true, decision };
    },
  });

  const updateDecisionTool = tool({
    description: "Record what the user actually decided (finalChoice) once they tell you — never infer this from tone or guess it. The decisionId MUST come from a prior get_decisions call.",
    inputSchema: z.object({ decisionId: z.number(), finalChoice: z.string().optional(), missingInfo: z.string().optional() }),
    execute: async (args) =>
      dedupedWrite("update_decision", args, async () => {
        const { decisionId, ...patch } = args;
        const result = await updateDecision(userId, decisionId, patch);
        if (!result.ok) return { ok: false, error: result.error };
        return { ok: true, status: result.decision.status };
      }),
  });

  // --- Weekly Personal Review ----------------------------------------------

  const getWeeklyReviewTool = tool({
    description: "Get the user's real weekly review — task completion, goal movement, project attention needed, subjects studied, and streak, for a given week. Never invents an achievement not backed by a real completed row.",
    inputSchema: z.object({ weekOffset: z.number().min(-8).max(0).default(0).describe("0 = this week, -1 = last week, etc.") }),
    execute: async ({ weekOffset }) => {
      const target = new Date();
      target.setDate(target.getDate() + weekOffset * 7);
      const review = await generateWeeklyReview(userId, weekStartOf(target));
      return { weekStartDateKey: review.weekStartDateKey, summary: review.summary, userCorrections: review.userCorrections };
    },
  });

  // --- Skills & Growth Tracker --------------------------------------------
  // Never claim a skill is mastered from a conversation — status changes
  // here are limited to active/paused; "achieved_milestone" is user-set
  // only, through the UI, not through this tool.

  const getSkillsTool = tool({
    description: "Get the user's real skills with real logged-activity progress (count, total minutes) — never estimate progress from conversation.",
    inputSchema: z.object({}),
    execute: async () => ({ skills: await getSkillsWithProgress(userId) }),
  });

  const createSkillTool = tool({
    description: "Add a new skill the user wants to develop. Reversible, no confirmation gate needed beyond normal conversation.",
    inputSchema: z.object({ name: z.string(), category: z.string().optional(), targetLevel: z.string().optional().describe("The user's own description of what 'good enough' looks like for them.") }),
    execute: async (args) =>
      dedupedWrite("create_skill", args, async () => {
        const result = await createSkill(userId, args);
        return { ok: true, skillId: result.skill.id, deduped: result.deduped };
      }),
  });

  const addSkillActivityTool = tool({
    description: "Log a real completed activity (practice, a small project, a review) toward a skill. The skillId MUST come from a prior get_skills call. Never log an activity the user didn't actually describe doing.",
    inputSchema: z.object({
      skillId: z.number(),
      title: z.string(),
      kind: z.enum(SKILL_ACTIVITY_KINDS as unknown as [SkillActivityKind, ...SkillActivityKind[]]).default("practice"),
      minutes: z.number().optional(),
      notes: z.string().optional(),
    }),
    execute: async (args) =>
      dedupedWrite("add_skill_activity", args, async () => {
        const { skillId, ...rest } = args;
        const result = await addSkillActivity(userId, skillId, rest);
        if (!result.ok) return { ok: false, error: result.error };
        return { ok: true, activityId: result.activity.id };
      }),
  });

  const addSkillResourceTool = tool({
    description: "Save a real learning resource (article, course, book) the user mentioned for a skill. The skillId MUST come from a prior get_skills call.",
    inputSchema: z.object({ skillId: z.number(), title: z.string(), url: z.string().optional(), notes: z.string().optional() }),
    execute: async (args) =>
      dedupedWrite("add_skill_resource", args, async () => {
        const { skillId, ...rest } = args;
        const result = await addSkillResource(userId, skillId, rest);
        if (!result.ok) return { ok: false, error: result.error };
        return { ok: true, resourceId: result.resource.id };
      }),
  });

  const getSkillProgressTool = tool({
    description: "Get full real detail on one skill: all logged activities, resources, and totals. The skillId MUST come from a prior get_skills call.",
    inputSchema: z.object({ skillId: z.number() }),
    execute: async ({ skillId }) => {
      const skill = await getSkillDetails(userId, skillId);
      if (!skill) return { ok: false, error: "No skill with that id exists." };
      return { ok: true, skill };
    },
  });

  // --- Context-to-Action Engine --------------------------------------------
  // Read-only — accepting/dismissing a suggestion happens through the UI,
  // and accepting one never auto-executes anything; it only points at the
  // normal tool/flow for that action (e.g. create_project_milestone).

  const getSuggestedActionsTool = tool({
    description: "Get real, currently pending suggested actions for the user — each one grounded in a real signal (a goal with no milestones, a stale/blocked project, a weak topic, an unconnected document). Use this to proactively offer ONE relevant suggestion when it fits the conversation, not as a checklist to recite.",
    inputSchema: z.object({}),
    execute: async () => ({ suggestions: await getPendingSuggestions(userId) }),
  });

  return {
    get_tasks: getTasksTool,
    get_reminders: getRemindersTool,
    search_memories: searchMemoriesTool,
    create_task: createTaskTool,
    complete_task: completeTaskTool,
    postpone_task: postponeTaskTool,
    create_reminder: createReminderTool,
    save_memory: saveMemoryTool,
    get_goals: getGoalsTool,
    create_goal: createGoalTool,
    update_goal: updateGoalTool,
    create_milestone: createMilestoneTool,
    get_daily_plan: getDailyPlanTool,
    propose_daily_plan: proposeDailyPlanTool,
    save_confirmed_plan: saveConfirmedPlanTool,
    get_task_dependencies: getTaskDependenciesTool,
    update_task_priority: updateTaskPriorityTool,
    get_upcoming_deadlines: getUpcomingDeadlinesTool,
    get_connections: getConnectionsTool,
    verify_calculation: verifyCalculationTool,
    get_academic_profile: getAcademicProfileTool,
    get_subject_progress: getSubjectProgressTool,
    get_weak_topics: getWeakTopicsTool,
    get_topic_mastery: getTopicMasteryTool,
    get_study_recommendations: getStudyRecommendationsTool,
    get_mistakes: getMistakesTool,
    get_mistake_based_revision: getMistakeBasedRevisionTool,
    get_upcoming_exams: getUpcomingExamsTool,
    get_assessment_results: getAssessmentResultsTool,
    generate_practice_questions: generatePracticeQuestionsTool,
    create_revision_plan: createRevisionPlanTool,
    get_projects: getProjectsTool,
    get_project_details: getProjectDetailsTool,
    get_project_progress: getProjectProgressTool,
    get_project_history: getProjectHistoryTool,
    get_project_recommendations: getProjectRecommendationsTool,
    create_project: createProjectTool,
    update_project: updateProjectTool,
    create_project_milestone: createProjectMilestoneTool,
    update_project_milestone: updateProjectMilestoneTool,
    create_project_task: createProjectTaskTool,
    update_project_task: updateProjectTaskTool,
    add_project_note: addProjectNoteTool,
    get_documents: getDocumentsTool,
    search_documents: searchDocumentsTool,
    get_document_chunks: getDocumentChunksTool,
    get_location: getLocationTool,
    get_local_weather: getLocalWeatherTool,
    get_nearby_places: getNearbyPlacesTool,
    get_local_news: getLocalNewsTool,
    get_distance_to: getDistanceToTool,
    get_daily_briefing: getDailyBriefingTool,
    start_focus_session: startFocusSessionTool,
    end_focus_session: endFocusSessionTool,
    get_focus_progress: getFocusProgressTool,
    save_decision: saveDecisionTool,
    get_decisions: getDecisionsTool,
    get_decision_details: getDecisionDetailsTool,
    update_decision: updateDecisionTool,
    get_weekly_review: getWeeklyReviewTool,
    get_skills: getSkillsTool,
    create_skill: createSkillTool,
    add_skill_activity: addSkillActivityTool,
    add_skill_resource: addSkillResourceTool,
    get_skill_progress: getSkillProgressTool,
    get_suggested_actions: getSuggestedActionsTool,
  };
}

export type AiraTools = ReturnType<typeof createAiraTools>;
