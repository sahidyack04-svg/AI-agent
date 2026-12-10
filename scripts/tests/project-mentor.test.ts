// Integration tests for Project Mentor against the real database, using
// clearly-marked isolated test rows cleaned up within each test — never
// touches real user data.
import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import {
  computeProjectProgress,
  createProject,
  updateProject,
  getProjectDetails,
  createProjectMilestone,
  updateProjectMilestone,
  createProjectTask,
  updateProjectTask,
  getBlockedTasks,
  pickNextTask,
  getProjectRecommendations,
} from "@/lib/projects";
import { inferLinks, getRelevantConnections } from "@/lib/intelligenceGraph";
import { createAiraTools } from "@/lib/aiTools";
import { testUserId, secondTestUserId } from "./testUsers";

const MARKER = "__TEST_PROJECT__";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function callTool<T>(tool: any, input: unknown): Promise<T> {
  return (await tool.execute(input, { toolCallId: "test", messages: [] })) as T;
}

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("computeProjectProgress: zero tasks -> null, not a fake 0%", () => {
    assert.equal(computeProjectProgress([]).percent, null);
  });

  t.test("computeProjectProgress: mixed statuses -> correct rounded percentage", () => {
    const result = computeProjectProgress([{ status: "completed" }, { status: "todo" }, { status: "completed" }, { status: "blocked" }]);
    assert.deepEqual(result, { completed: 2, total: 4, percent: 50 });
  });

  t.test("createProject + getProjectDetails: creates with milestones and real progress", async () => {
    const userId = testUserId();
    const project = await createProject(userId, {
      name: `${MARKER} App`,
      objective: "Ship a working demo",
      milestones: [{ title: "Setup" }, { title: "Build core feature" }],
    });
    try {
      assert.equal(project.milestones.length, 2);
      const details = await getProjectDetails(userId, project.id);
      assert.ok(details);
      assert.equal(details?.objective, "Ship a working demo");
      assert.equal(details?.progress.percent, null, "no tasks yet -> null, not 0%");
    } finally {
      await prisma.project.delete({ where: { id: project.id } });
    }
  });

  t.test("updateProject: status change persists; rejects a project belonging to another user", async () => {
    const userId = testUserId();
    const otherUserId = secondTestUserId();
    const project = await createProject(userId, { name: `${MARKER} Status` });
    try {
      const result = await updateProject(userId, project.id, { status: "active" });
      assert.ok(result.ok);
      if (result.ok) assert.equal(result.project.status, "active");

      const forbidden = await updateProject(otherUserId, project.id, { status: "completed" });
      assert.equal(forbidden.ok, false, "a different user must never update this project");

      const stillActive = await prisma.project.findUnique({ where: { id: project.id } });
      assert.equal(stillActive?.status, "active", "the forbidden update must have had zero effect");
    } finally {
      await prisma.project.delete({ where: { id: project.id } });
    }
  });

  t.test("createProjectMilestone/updateProjectMilestone: create then toggle status", async () => {
    const userId = testUserId();
    const project = await createProject(userId, { name: `${MARKER} Milestones` });
    try {
      const created = await createProjectMilestone(userId, project.id, { title: "Design" });
      assert.ok(created.ok);
      if (!created.ok) return;
      const updated = await updateProjectMilestone(userId, project.id, created.milestone.id, { status: "completed" });
      assert.ok(updated.ok);
      if (updated.ok) assert.equal(updated.milestone.status, "completed");
    } finally {
      await prisma.project.delete({ where: { id: project.id } });
    }
  });

  t.test("createProjectTask: rejects a dependsOnTaskId that isn't a real task on this project", async () => {
    const userId = testUserId();
    const project = await createProject(userId, { name: `${MARKER} Dep` });
    try {
      const result = await createProjectTask(userId, project.id, { title: "Deploy", dependsOnTaskId: 999_999_999 });
      assert.equal(result.ok, false);
    } finally {
      await prisma.project.delete({ where: { id: project.id } });
    }
  });

  t.test("updateProjectTask: marking completed sets completedAt; moving off 'blocked' clears blockedReason", async () => {
    const userId = testUserId();
    const project = await createProject(userId, { name: `${MARKER} Task Lifecycle` });
    try {
      const created = await createProjectTask(userId, project.id, { title: "Write tests" });
      assert.ok(created.ok);
      if (!created.ok) return;

      const blocked = await updateProjectTask(userId, created.task.id, { status: "blocked", blockedReason: "Waiting on API keys" });
      assert.ok(blocked.ok);
      if (blocked.ok) assert.equal(blocked.task.blockedReason, "Waiting on API keys");

      const completed = await updateProjectTask(userId, created.task.id, { status: "completed" });
      assert.ok(completed.ok);
      if (completed.ok) {
        assert.equal(completed.task.status, "completed");
        assert.ok(completed.task.completedAt, "completedAt must be set on completion");
        assert.equal(completed.task.blockedReason, null, "blockedReason must clear once no longer blocked");
      }
    } finally {
      await prisma.project.delete({ where: { id: project.id } });
    }
  });

  t.test("getBlockedTasks: finds explicit blocked tasks and dependency-blocked tasks with a real reason", async () => {
    const userId = testUserId();
    const project = await createProject(userId, { name: `${MARKER} Blockers` });
    try {
      const explicit = await createProjectTask(userId, project.id, { title: "Needs review" });
      assert.ok(explicit.ok);
      if (explicit.ok) await updateProjectTask(userId, explicit.task.id, { status: "blocked", blockedReason: "Needs reviewer approval" });

      const dependency = await createProjectTask(userId, project.id, { title: "Base task" });
      assert.ok(dependency.ok);
      if (!dependency.ok) return;
      const dependent = await createProjectTask(userId, project.id, { title: "Dependent task", dependsOnTaskId: dependency.task.id });
      assert.ok(dependent.ok);

      const blocked = await getBlockedTasks(userId, project.id);
      assert.equal(blocked.length, 2);
      const explicitEntry = blocked.find((b) => b.title === "Needs review");
      assert.equal(explicitEntry?.reason, "Needs reviewer approval");
      const depEntry = blocked.find((b) => b.title === "Dependent task");
      assert.ok(depEntry?.reason.includes("Base task"), "dependency reason must name the real blocking task");
    } finally {
      await prisma.project.delete({ where: { id: project.id } });
    }
  });

  t.test("pickNextTask: skips completed and blocked tasks, prefers the earliest incomplete milestone", () => {
    const milestones = [{ id: 1, title: "M1", status: "completed", order: 0 }, { id: 2, title: "M2", status: "pending", order: 1 }];
    const tasks = [
      { id: 1, title: "done in M1", status: "completed", order: 0, milestoneId: 1 },
      { id: 2, title: "blocked in M2", status: "blocked", order: 0, milestoneId: 2 },
      { id: 3, title: "next in M2", status: "todo", order: 1, milestoneId: 2 },
    ];
    const result = pickNextTask(tasks, milestones);
    assert.equal(result?.task.title, "next in M2");
    assert.equal(result?.milestoneTitle, "M2");
  });

  t.test("pickNextTask: returns null when nothing is actionable, never guesses a task", () => {
    const result = pickNextTask([{ id: 1, title: "x", status: "completed", order: 0, milestoneId: null }], []);
    assert.equal(result, null);
  });

  t.test("getProjectRecommendations: recommends the real next task for an active project with work left", async () => {
    const userId = testUserId();
    const project = await createProject(userId, { name: `${MARKER} Recommend` });
    try {
      await updateProject(userId, project.id, { status: "active" });
      const task = await createProjectTask(userId, project.id, { title: "Implement login" });
      assert.ok(task.ok);

      const recs = await getProjectRecommendations(userId, project.id);
      assert.equal(recs.length, 1);
      assert.equal(recs[0].taskTitle, "Implement login");
    } finally {
      await prisma.project.delete({ where: { id: project.id } });
    }
  });

  t.test("inferLinks: connects a project to a goal/subject/interest it genuinely mentions", async () => {
    const userId = testUserId();
    const subjectName = `${MARKER}Python`;
    const subject = await prisma.subject.create({ data: { userId, name: subjectName } });
    const goalName = `${MARKER}LearnAI`;
    const goal = await prisma.goal.create({ data: { userId, title: goalName, category: "project" } });
    const project = await createProject(userId, { name: `${MARKER} AI App`, description: `An app built with ${subjectName} that supports ${goalName}` });
    try {
      await inferLinks(userId);
      const connections = await getRelevantConnections(userId, "project", project.id);
      const toSubject = connections.find((c) => c.target.type === "subject" || c.source.type === "subject");
      const toGoal = connections.find((c) => c.target.type === "goal" || c.source.type === "goal");
      assert.ok(toSubject, "project must be linked to the subject it genuinely mentions");
      assert.ok(toGoal, "project must be linked to the goal it genuinely mentions");
    } finally {
      await prisma.intelligenceLink.deleteMany({ where: { userId, OR: [{ sourceId: project.id, sourceType: "project" }, { targetId: project.id, targetType: "project" }] } });
      await prisma.project.delete({ where: { id: project.id } });
      await prisma.goal.delete({ where: { id: goal.id } });
      await prisma.subject.delete({ where: { id: subject.id } });
    }
  });

  t.test("AI tool ownership: a user's project tools can never read or mutate another user's project", async () => {
    const userId = testUserId();
    const otherUserId = secondTestUserId();
    const foreignProject = await createProject(otherUserId, { name: `${MARKER} Foreign` });
    try {
      const tools = createAiraTools(userId);
      const details = await callTool<{ ok: boolean }>(tools.get_project_details, { projectId: foreignProject.id });
      assert.equal(details.ok, false, "must not return another user's project details");

      const update = await callTool<{ ok: boolean }>(tools.update_project, { projectId: foreignProject.id, status: "archived" });
      assert.equal(update.ok, false, "must not update another user's project");

      const stillPlanning = await prisma.project.findUnique({ where: { id: foreignProject.id } });
      assert.equal(stillPlanning?.status, "planning", "the forbidden update must have had zero effect");
    } finally {
      await prisma.project.delete({ where: { id: foreignProject.id } });
    }
  });

  t.test("create_project tool: calling with IDENTICAL args twice in one createAiraTools() instance creates only one project", async () => {
    const userId = testUserId();
    const tools = createAiraTools(userId);
    const args = { name: `${MARKER} Dedup` };
    try {
      const [first, second] = await Promise.all([
        callTool<{ ok: boolean; projectId: number }>(tools.create_project, args),
        callTool<{ ok: boolean; projectId: number }>(tools.create_project, args),
      ]);
      assert.equal(first.projectId, second.projectId, "the second identical call must be deduped against the first, not create a new row");
      const count = await prisma.project.count({ where: { userId, name: args.name } });
      assert.equal(count, 1);
    } finally {
      await prisma.project.deleteMany({ where: { userId, name: args.name } });
    }
  });

  t.test("create_project_task tool: rejects a milestoneId that doesn't belong to the given project", async () => {
    const userId = testUserId();
    const projectA = await createProject(userId, { name: `${MARKER} TaskScopeA` });
    const projectB = await createProject(userId, { name: `${MARKER} TaskScopeB` });
    try {
      const milestoneOnB = await createProjectMilestone(userId, projectB.id, { title: "B milestone" });
      assert.ok(milestoneOnB.ok);
      if (!milestoneOnB.ok) return;

      const tools = createAiraTools(userId);
      const result = await callTool<{ ok: boolean }>(tools.create_project_task, { projectId: projectA.id, title: "Cross-project task", milestoneId: milestoneOnB.milestone.id });
      assert.equal(result.ok, false, "a milestone from a different project must never be attached");
    } finally {
      await prisma.project.delete({ where: { id: projectA.id } });
      await prisma.project.delete({ where: { id: projectB.id } });
    }
  });
}
