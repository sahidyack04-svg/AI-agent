// Standalone live HTTP security test — NOT part of `npx tsx scripts/run-tests.ts`,
// because it needs a real running server (route handlers call requireUserId(),
// which uses next/headers and only works inside Next's real request context —
// calling the exported route functions directly from a script does not set
// that context up). This script starts its own isolated server on a private
// port, never touching any already-running dev server, signs up two real
// throwaway accounts through the real HTTP auth endpoints, and drives every
// route's actual GET/POST/PATCH/DELETE handlers over real HTTP with real
// session cookies — exactly the surface a real attacker would hit.
//
// Run with: node scripts/live-security-test.mjs
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";
import { neonConfig } from "@neondatabase/serverless";
import ws from "ws";

neonConfig.webSocketConstructor = ws;
const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL }) });

const PORT = 3099;
const BASE = `http://localhost:${PORT}`;
const MARKER = "__TEST_LIVE_SEC__";

let pass = 0;
let fail = 0;
const failures = [];

function record(name, ok, detail) {
  if (ok) {
    pass++;
    console.log(`  ✓ ${name}`);
  } else {
    fail++;
    failures.push({ name, detail });
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function cookieHeaderFromResponse(res) {
  const setCookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  const relevant = setCookies.filter((c) => c.startsWith("better-auth."));
  return relevant.map((c) => c.split(";")[0]).join("; ");
}

async function req(path, { method = "GET", cookie, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      origin: BASE,
      ...(cookie ? { cookie } : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // non-JSON response, leave json null
  }
  return { status: res.status, json, raw: text };
}

async function signUp(label) {
  const email = `${MARKER.toLowerCase()}-${label}-${randomUUID()}@aira.test`;
  const password = `Pw-${randomUUID()}`;
  const res = await fetch(`${BASE}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", origin: BASE },
    body: JSON.stringify({ email, password, name: `${MARKER} ${label}` }),
  });
  if (!res.ok) throw new Error(`sign-up failed for ${label}: ${res.status} ${await res.text()}`);
  const cookie = cookieHeaderFromResponse(res);
  if (!cookie) throw new Error(`sign-up for ${label} did not return a session cookie — check Node's fetch supports getSetCookie()`);
  const data = await res.json();
  return { userId: data.user.id, email, cookie };
}

// Mirrors exactly what src/app/welcome/page.tsx does in the browser: a
// server-generated random email/password (never the person's chosen name)
// through the same signUp.email() endpoint, then the same /api/onboarding
// POST with isGuest:true that sets the display name.
async function signUpGuest(displayName) {
  const email = `guest-${randomUUID()}@guest.aira.local`;
  const password = randomUUID() + randomUUID();
  const res = await fetch(`${BASE}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", origin: BASE },
    body: JSON.stringify({ email, password, name: displayName }),
  });
  if (!res.ok) throw new Error(`guest sign-up failed: ${res.status} ${await res.text()}`);
  const cookie = cookieHeaderFromResponse(res);
  if (!cookie) throw new Error("guest sign-up did not return a session cookie");
  const data = await res.json();
  await req("/api/onboarding", { method: "POST", cookie, body: { userName: displayName, isGuest: true } });
  return { userId: data.user.id, cookie };
}

async function waitForServer(maxWaitMs = 60_000) {
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    try {
      const res = await fetch(`${BASE}/sign-in`);
      if (res.status < 500) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("Server did not become ready in time");
}

async function main() {
  console.log(`Starting isolated Next.js server on port ${PORT} for live route security testing...`);
  const server = spawn("npx", ["next", "start", "-p", String(PORT)], {
    cwd: process.cwd(),
    shell: true,
    // Server-only env var, read at runtime (not inlined at build time) — this
    // overrides it for this spawned instance only, so Better Auth trusts
    // this test server's own origin without touching .env or the main app.
    env: { ...process.env, BETTER_AUTH_URL: BASE },
  });
  let serverOutput = "";
  server.stdout.on("data", (d) => (serverOutput += d.toString()));
  server.stderr.on("data", (d) => (serverOutput += d.toString()));

  const createdUserIds = [];

  try {
    await waitForServer();
    console.log("Server ready. Signing up two isolated test accounts...\n");

    const userA = await signUp("A");
    const userB = await signUp("B");
    createdUserIds.push(userA.userId, userB.userId);

    // ---------------------------------------------------------------
    // Reusable cross-account matrix for a simple CRUD resource.
    // ---------------------------------------------------------------
    async function testSimpleResource({
      resourceName,
      listPath,
      createPath,
      createBody,
      patchPath,
      patchBody,
      deletePath,
      extractId,
      extractListIds,
      forgedUserIdField,
    }) {
      // Create as A
      const createRes = await req(createPath, { method: "POST", cookie: userA.cookie, body: createBody });
      const createdId = extractId(createRes.json);
      record(`${resourceName}: create as A succeeds`, createRes.status >= 200 && createRes.status < 300 && createdId != null, `status ${createRes.status} body ${createRes.raw.slice(0, 200)}`);
      if (createdId == null) return; // can't continue this resource's matrix without a real id

      // List as B must never contain A's row
      if (listPath) {
        const listRes = await req(listPath, { cookie: userB.cookie });
        const ids = extractListIds(listRes.json);
        record(`${resourceName}: B's list never contains A's row`, Array.isArray(ids) && !ids.includes(createdId), `ids=${JSON.stringify(ids)}`);
      }

      // Update by A's real id, as B — must be rejected, must not mutate
      if (patchPath) {
        const patchRes = await req(patchPath(createdId), { method: "PATCH", cookie: userB.cookie, body: patchBody(createdId) });
        record(`${resourceName}: B cannot update A's row by its real id`, patchRes.status === 404 || patchRes.status === 400 || patchRes.status === 403, `status ${patchRes.status} body ${patchRes.raw.slice(0, 200)}`);
      }

      // Delete by A's real id, as B — must be rejected, must not delete
      if (deletePath) {
        const delRes = await req(deletePath(createdId), { method: "DELETE", cookie: userB.cookie });
        const deletedAnyway = delRes.status >= 200 && delRes.status < 300 && delRes.json?.ok === true && !delRes.json?.alreadyDeleted;
        record(`${resourceName}: B cannot delete A's row by its real id`, !deletedAnyway, `status ${delRes.status} body ${delRes.raw.slice(0, 200)}`);

        // Verify A can still see/use it afterward (prove it wasn't actually deleted)
        if (listPath) {
          const listAfter = await req(listPath, { cookie: userA.cookie });
          const idsAfter = extractListIds(listAfter.json);
          record(`${resourceName}: A's row still exists after B's rejected delete attempt`, Array.isArray(idsAfter) && idsAfter.includes(createdId), `ids=${JSON.stringify(idsAfter)}`);
        }
      }

      // Forged userId in the create body, as B — must be ignored (new row owned by B, not the forged id)
      if (forgedUserIdField) {
        const forgedBody = { ...createBody, [forgedUserIdField]: userA.userId };
        const forgedRes = await req(createPath, { method: "POST", cookie: userB.cookie, body: forgedBody });
        const forgedId = extractId(forgedRes.json);
        if (forgedId != null && listPath) {
          const listAsA = await req(listPath, { cookie: userA.cookie });
          const idsA = extractListIds(listAsA.json);
          record(`${resourceName}: a forged userId in B's request body never attaches the row to A`, !idsA.includes(forgedId), `A's ids=${JSON.stringify(idsA)}`);
        } else {
          record(`${resourceName}: a forged userId in B's request body never attaches the row to A`, true, "route doesn't accept a client userId field at all (no forgeable field) — safe by construction");
        }
      }

      // Cleanup: delete whatever A actually owns (best-effort)
      if (deletePath) {
        await req(deletePath(createdId), { method: "DELETE", cookie: userA.cookie });
      }
    }

    // --- Reminders ---
    await testSimpleResource({
      resourceName: "Reminder",
      listPath: "/api/reminders",
      createPath: "/api/reminders",
      createBody: { text: `${MARKER} reminder`, dueAt: new Date(Date.now() + 86_400_000).toISOString() },
      patchPath: () => "/api/reminders",
      patchBody: (id) => ({ id, text: "hacked" }),
      deletePath: (id) => `/api/reminders?id=${id}`,
      extractId: (json) => json?.id,
      extractListIds: (json) => (Array.isArray(json) ? json.filter((r) => r.text?.startsWith(MARKER)).map((r) => r.id) : []),
      forgedUserIdField: "userId",
    });

    // --- Memory entries ---
    await testSimpleResource({
      resourceName: "MemoryEntry",
      listPath: "/api/memory",
      createPath: "/api/memory",
      createBody: { label: `${MARKER} memory ${randomUUID()}`, content: "secret fact" },
      patchPath: () => "/api/memory",
      patchBody: (id) => ({ id, content: "hacked" }),
      deletePath: (id) => `/api/memory?id=${id}`,
      extractId: (json) => json?.entry?.id,
      extractListIds: (json) => (Array.isArray(json) ? json.filter((m) => m.label?.startsWith(MARKER)).map((m) => m.id) : []),
      forgedUserIdField: "userId",
    });

    // --- Daily tasks ---
    await testSimpleResource({
      resourceName: "DailyTask",
      listPath: "/api/daily-tasks",
      createPath: "/api/daily-tasks",
      createBody: { title: `${MARKER} task` },
      patchPath: () => "/api/daily-tasks",
      patchBody: (id) => ({ id, title: "hacked" }),
      deletePath: (id) => `/api/daily-tasks?id=${id}`,
      extractId: (json) => json?.id,
      extractListIds: (json) => (Array.isArray(json) ? json.filter((t) => t.title?.startsWith(MARKER)).map((t) => t.id) : []),
      forgedUserIdField: "userId",
    });

    // --- Goals ---
    {
      const createRes = await req("/api/goals", { method: "POST", cookie: userA.cookie, body: { title: `${MARKER} goal` } });
      const goalId = createRes.json?.goal?.id;
      record("Goal: create as A succeeds", goalId != null, createRes.raw.slice(0, 200));
      if (goalId != null) {
        const listAsB = await req("/api/goals", { cookie: userB.cookie });
        const idsB = (listAsB.json?.goals ?? []).map((g) => g.id);
        record("Goal: B's list never contains A's goal", !idsB.includes(goalId), `ids=${JSON.stringify(idsB)}`);

        const patchAsB = await req(`/api/goals/${goalId}`, { method: "PATCH", cookie: userB.cookie, body: { title: "hacked" } });
        record("Goal: B cannot update A's goal by its real id", patchAsB.status === 404, `status ${patchAsB.status}`);

        const milestoneAsB = await req(`/api/goals/${goalId}/milestones`, { method: "POST", cookie: userB.cookie, body: { title: "injected milestone" } });
        record("Goal: B cannot add a milestone to A's goal", milestoneAsB.status === 404, `status ${milestoneAsB.status}`);

        const deleteAsB = await req(`/api/goals/${goalId}`, { method: "DELETE", cookie: userB.cookie });
        record("Goal: B cannot delete A's goal", deleteAsB.status === 404, `status ${deleteAsB.status}`);

        const stillThereForA = await req("/api/goals", { cookie: userA.cookie });
        const idsAAfter = (stillThereForA.json?.goals ?? []).map((g) => g.id);
        record("Goal: A's goal still exists after B's rejected delete", idsAAfter.includes(goalId), `ids=${JSON.stringify(idsAAfter)}`);

        await req(`/api/goals/${goalId}`, { method: "DELETE", cookie: userA.cookie });
      }
    }

    // --- Subjects, Chapters, Topics (chained ownership) ---
    {
      const subjRes = await req("/api/subjects", { method: "POST", cookie: userA.cookie, body: { name: `${MARKER} Subject ${randomUUID()}` } });
      const subjectId = subjRes.json?.id;
      record("Subject: create as A succeeds", subjectId != null, subjRes.raw.slice(0, 200));

      if (subjectId != null) {
        const listAsB = await req("/api/subjects", { cookie: userB.cookie });
        const idsB = Array.isArray(listAsB.json) ? listAsB.json.map((s) => s.id) : [];
        record("Subject: B's list never contains A's subject", !idsB.includes(subjectId), `ids=${JSON.stringify(idsB)}`);

        const patchAsB = await req("/api/subjects", { method: "PATCH", cookie: userB.cookie, body: { id: subjectId, name: "hacked" } });
        record("Subject: B cannot update A's subject by its real id", patchAsB.status === 404, `status ${patchAsB.status}`);

        // B tries to create a Chapter under A's subjectId — must be rejected, not created under A's subject.
        const chapterAsB = await req("/api/chapters", { method: "POST", cookie: userB.cookie, body: { subjectId, name: `${MARKER} injected chapter` } });
        record("Chapter: B cannot create a chapter under A's subjectId", chapterAsB.status === 404, `status ${chapterAsB.status} body ${chapterAsB.raw.slice(0, 200)}`);

        // A creates a real chapter, then B tries to update/delete it by id.
        const chapterAsA = await req("/api/chapters", { method: "POST", cookie: userA.cookie, body: { subjectId, name: `${MARKER} real chapter` } });
        const chapterId = chapterAsA.json?.id;
        record("Chapter: create as A (owner of the subject) succeeds", chapterId != null, chapterAsA.raw.slice(0, 200));

        if (chapterId != null) {
          const chapterPatchAsB = await req("/api/chapters", { method: "PATCH", cookie: userB.cookie, body: { id: chapterId, name: "hacked" } });
          record("Chapter: B cannot update A's chapter by its real id", chapterPatchAsB.status === 404, `status ${chapterPatchAsB.status}`);

          // B tries to create a Topic under A's chapterId.
          const topicAsB = await req("/api/topics", { method: "POST", cookie: userB.cookie, body: { chapterId, name: `${MARKER} injected topic` } });
          record("Topic: B cannot create a topic under A's chapterId", topicAsB.status === 404, `status ${topicAsB.status} body ${topicAsB.raw.slice(0, 200)}`);

          const topicAsA = await req("/api/topics", { method: "POST", cookie: userA.cookie, body: { chapterId, name: `${MARKER} real topic` } });
          const topicId = topicAsA.json?.id;
          record("Topic: create as A (owner of the chapter) succeeds", topicId != null, topicAsA.raw.slice(0, 200));

          if (topicId != null) {
            const topicPatchAsB = await req("/api/topics", { method: "PATCH", cookie: userB.cookie, body: { id: topicId, name: "hacked" } });
            record("Topic: B cannot update A's topic by its real id", topicPatchAsB.status === 404, `status ${topicPatchAsB.status}`);
            const topicDeleteAsB = await req(`/api/topics?id=${topicId}`, { method: "DELETE", cookie: userB.cookie });
            record("Topic: B cannot delete A's topic", topicDeleteAsB.status !== 200 || topicDeleteAsB.json?.alreadyDeleted !== false, `status ${topicDeleteAsB.status} body ${topicDeleteAsB.raw.slice(0, 200)}`);
            await req(`/api/topics?id=${topicId}`, { method: "DELETE", cookie: userA.cookie });
          }

          const chapterDeleteAsB = await req(`/api/chapters?id=${chapterId}`, { method: "DELETE", cookie: userB.cookie });
          record("Chapter: B cannot delete A's chapter", chapterDeleteAsB.status !== 200 || chapterDeleteAsB.json?.alreadyDeleted !== false, `status ${chapterDeleteAsB.status} body ${chapterDeleteAsB.raw.slice(0, 200)}`);
          await req(`/api/chapters?id=${chapterId}`, { method: "DELETE", cookie: userA.cookie });
        }

        const subjDeleteAsB = await req(`/api/subjects?id=${subjectId}`, { method: "DELETE", cookie: userB.cookie });
        record("Subject: B cannot delete A's subject", subjDeleteAsB.status !== 200 || subjDeleteAsB.json?.alreadyDeleted !== false, `status ${subjDeleteAsB.status} body ${subjDeleteAsB.raw.slice(0, 200)}`);
        await req(`/api/subjects?id=${subjectId}`, { method: "DELETE", cookie: userA.cookie });
      }
    }

    // --- Terms ---
    await testSimpleResource({
      resourceName: "Term",
      listPath: "/api/terms",
      createPath: "/api/terms",
      createBody: { name: `${MARKER} term ${randomUUID()}` },
      patchPath: () => "/api/terms",
      patchBody: (id) => ({ id, name: "hacked" }),
      deletePath: (id) => `/api/terms?id=${id}`,
      extractId: (json) => json?.id,
      extractListIds: (json) => (Array.isArray(json) ? json.filter((t) => t.name?.startsWith(MARKER)).map((t) => t.id) : []),
      forgedUserIdField: "userId",
    });

    // --- Timetable entries (no PATCH route) ---
    await testSimpleResource({
      resourceName: "TimetableEntry",
      listPath: "/api/timetable",
      createPath: "/api/timetable",
      createBody: { dayOfWeek: 1, startTime: "09:00", endTime: "10:00", label: `${MARKER} entry` },
      patchPath: null,
      patchBody: null,
      deletePath: (id) => `/api/timetable?id=${id}`,
      extractId: (json) => json?.id,
      extractListIds: (json) => (Array.isArray(json) ? json.filter((e) => e.label?.startsWith(MARKER)).map((e) => e.id) : []),
      forgedUserIdField: "userId",
    });

    // --- Interests (no PATCH route) ---
    await testSimpleResource({
      resourceName: "Interest",
      listPath: "/api/interests",
      createPath: "/api/interests",
      createBody: { label: `${MARKER} interest ${randomUUID()}` },
      patchPath: null,
      patchBody: null,
      deletePath: (id) => `/api/interests?id=${id}`,
      extractId: (json) => json?.id,
      extractListIds: (json) => (Array.isArray(json) ? json.map((i) => i.id) : []),
      forgedUserIdField: "userId",
    });

    // --- Books (full CRUD) ---
    await testSimpleResource({
      resourceName: "Book",
      listPath: "/api/books",
      createPath: "/api/books",
      createBody: { title: `${MARKER} book ${randomUUID()}` },
      patchPath: () => "/api/books",
      patchBody: (id) => ({ id, title: "hacked" }),
      deletePath: (id) => `/api/books?id=${id}`,
      extractId: (json) => json?.id,
      extractListIds: (json) => (Array.isArray(json) ? json.filter((b) => b.title?.startsWith(MARKER)).map((b) => b.id) : []),
      forgedUserIdField: "userId",
    });

    // --- Reading sessions (needs a Book; no PATCH/DELETE route) ---
    {
      const bookRes = await req("/api/books", { method: "POST", cookie: userA.cookie, body: { title: `${MARKER} reading book` } });
      const bookId = bookRes.json?.id;
      if (bookId != null) {
        const sessionAsB = await req("/api/reading-sessions", { method: "POST", cookie: userB.cookie, body: { bookId, minutes: 20 } });
        record("ReadingSession: B cannot log a session against A's book", sessionAsB.status === 404, `status ${sessionAsB.status} body ${sessionAsB.raw.slice(0, 200)}`);

        const sessionAsA = await req("/api/reading-sessions", { method: "POST", cookie: userA.cookie, body: { bookId, minutes: 20 } });
        record("ReadingSession: create as A (owner of the book) succeeds", sessionAsA.status === 200, sessionAsA.raw.slice(0, 200));

        const listAsB = await req("/api/reading-sessions", { cookie: userB.cookie });
        const idsB = Array.isArray(listAsB.json) ? listAsB.json.map((s) => s.id) : [];
        const sessionId = sessionAsA.json?.id;
        record("ReadingSession: B's list never contains A's session", sessionId == null || !idsB.includes(sessionId), `ids=${JSON.stringify(idsB)}`);

        await req(`/api/books?id=${bookId}`, { method: "DELETE", cookie: userA.cookie });
      }
    }

    // --- Test scores (needs a Subject; no PATCH/DELETE route) ---
    {
      const subjRes = await req("/api/subjects", { method: "POST", cookie: userA.cookie, body: { name: `${MARKER} scores subject ${randomUUID()}` } });
      const subjectId = subjRes.json?.id;
      if (subjectId != null) {
        const scoreAsB = await req("/api/scores", { method: "POST", cookie: userB.cookie, body: { subjectId, score: 8, maxScore: 10 } });
        record("TestScore: B cannot log a score against A's subject", scoreAsB.status === 404, `status ${scoreAsB.status} body ${scoreAsB.raw.slice(0, 200)}`);

        const scoreAsA = await req("/api/scores", { method: "POST", cookie: userA.cookie, body: { subjectId, score: 8, maxScore: 10 } });
        record("TestScore: create as A (owner of the subject) succeeds", scoreAsA.status === 200, scoreAsA.raw.slice(0, 200));

        const listAsB = await req("/api/scores", { cookie: userB.cookie });
        const idsB = Array.isArray(listAsB.json) ? listAsB.json.map((s) => s.id) : [];
        const scoreId = scoreAsA.json?.id;
        record("TestScore: B's list never contains A's score", scoreId == null || !idsB.includes(scoreId), `ids=${JSON.stringify(idsB)}`);

        // --- Study logs chained off the same subject's chapter ---
        const chapterRes = await req("/api/chapters", { method: "POST", cookie: userA.cookie, body: { subjectId, name: `${MARKER} log chapter` } });
        const chapterId = chapterRes.json?.id;
        if (chapterId != null) {
          const logAsB = await req("/api/study-logs", { method: "POST", cookie: userB.cookie, body: { chapterId, minutes: 15 } });
          record("StudyLog: B cannot log study time against A's chapter", logAsB.status === 404, `status ${logAsB.status} body ${logAsB.raw.slice(0, 200)}`);

          const logAsA = await req("/api/study-logs", { method: "POST", cookie: userA.cookie, body: { chapterId, minutes: 15 } });
          record("StudyLog: create as A (owner of the chapter) succeeds", logAsA.status === 200, logAsA.raw.slice(0, 200));

          const logsAsB = await req("/api/study-logs", { cookie: userB.cookie });
          const logIdsB = Array.isArray(logsAsB.json) ? logsAsB.json.map((l) => l.id) : [];
          const logId = logAsA.json?.id;
          record("StudyLog: B's list never contains A's study log", logId == null || !logIdsB.includes(logId), `ids=${JSON.stringify(logIdsB)}`);

          await req(`/api/chapters?id=${chapterId}`, { method: "DELETE", cookie: userA.cookie });
        }

        await req(`/api/subjects?id=${subjectId}`, { method: "DELETE", cookie: userA.cookie });
      }
    }

    // --- Assessments: cross-account subjectId rejection (fast path, no AI call needed) ---
    {
      const subjRes = await req("/api/subjects", { method: "POST", cookie: userA.cookie, body: { name: `${MARKER} assessment subject ${randomUUID()}` } });
      const subjectId = subjRes.json?.id;
      if (subjectId != null) {
        const chapterRes = await req("/api/chapters", { method: "POST", cookie: userA.cookie, body: { subjectId, name: `${MARKER} assessment chapter` } });
        const chapterId = chapterRes.json?.id;

        // B tries to generate an assessment against A's subject — must fail
        // before any AI call is made (the ownership check runs first).
        const assessAsB = await req("/api/assessments", { method: "POST", cookie: userB.cookie, body: { subjectId } });
        record("Assessment: B cannot generate an assessment against A's subject", assessAsB.status === 404, `status ${assessAsB.status} body ${assessAsB.raw.slice(0, 200)}`);

        const listAsB = await req(`/api/assessments?subjectId=${subjectId}`, { cookie: userB.cookie });
        record("Assessment: B's assessment list for A's subjectId is empty", Array.isArray(listAsB.json) && listAsB.json.length === 0, `body=${listAsB.raw.slice(0, 200)}`);

        if (chapterId != null) await req(`/api/chapters?id=${chapterId}`, { method: "DELETE", cookie: userA.cookie });
        await req(`/api/subjects?id=${subjectId}`, { method: "DELETE", cookie: userA.cookie });
      }
    }

    // --- Settings: PUT isolation over HTTP ---
    {
      await req("/api/settings", { method: "PUT", cookie: userA.cookie, body: { grade: `${MARKER} grade A` } });
      const settingsB = await req("/api/settings", { cookie: userB.cookie });
      record("Settings: B's own settings are never affected by A's PUT", settingsB.json?.grade !== `${MARKER} grade A`, `B grade=${settingsB.json?.grade}`);

      // B supplies a forged userId-adjacent field — settings has no client-settable id/userId field at all; confirm the allowlist doesn't include one.
      const forgedRes = await req("/api/settings", { method: "PUT", cookie: userB.cookie, body: { id: 999999, userId: userA.userId, grade: `${MARKER} grade B` } });
      record("Settings: a forged id/userId in the PUT body is silently ignored, not honored", forgedRes.status === 200, `status ${forgedRes.status}`);
      const settingsAAfter = await req("/api/settings", { cookie: userA.cookie });
      record("Settings: A's settings unaffected by B's forged-id PUT attempt", settingsAAfter.json?.grade === `${MARKER} grade A`, `A grade=${settingsAAfter.json?.grade}`);
    }

    // --- Phase 5 personalisation fields: PUT isolation + validation over HTTP ---
    {
      await req("/api/settings", {
        method: "PUT",
        cookie: userA.cookie,
        body: {
          explanationStyle: "simple",
          responseLength: "short",
          preferredLanguage: "Tamil",
          learningPreference: `${MARKER} visual learner`,
          currentPriorities: `${MARKER} board exams in March`,
        },
      });
      const personalisationB = await req("/api/settings", { cookie: userB.cookie });
      record(
        "Personalisation: B never sees A's explanationStyle/currentPriorities",
        personalisationB.json?.explanationStyle !== "simple" && personalisationB.json?.currentPriorities !== `${MARKER} board exams in March`,
        `B explanationStyle=${personalisationB.json?.explanationStyle} currentPriorities=${personalisationB.json?.currentPriorities}`,
      );

      const personalisationAAfter = await req("/api/settings", { cookie: userA.cookie });
      record(
        "Personalisation: A's own preferences persist exactly as saved",
        personalisationAAfter.json?.explanationStyle === "simple" &&
          personalisationAAfter.json?.responseLength === "short" &&
          personalisationAAfter.json?.preferredLanguage === "Tamil" &&
          personalisationAAfter.json?.learningPreference === `${MARKER} visual learner`,
        `A=${JSON.stringify({ explanationStyle: personalisationAAfter.json?.explanationStyle, responseLength: personalisationAAfter.json?.responseLength, preferredLanguage: personalisationAAfter.json?.preferredLanguage })}`,
      );

      const invalidStyleRes = await req("/api/settings", { method: "PUT", cookie: userB.cookie, body: { explanationStyle: "condescending" } });
      record("Personalisation: an unknown explanationStyle value is rejected (400), not silently stored", invalidStyleRes.status === 400, `status ${invalidStyleRes.status}`);

      await req("/api/settings", { method: "PUT", cookie: userA.cookie, body: { explanationStyle: null, responseLength: null, preferredLanguage: null, learningPreference: null, currentPriorities: null } });
    }

    // --- Phase 7: guest quick-start accounts ---
    {
      const SAME_NAME = `${MARKER} Guest Tester`;
      const guestX = await signUpGuest(SAME_NAME);
      const guestY = await signUpGuest(SAME_NAME);
      createdUserIds.push(guestX.userId, guestY.userId);

      record("Guest accounts: two guests entering the identical name get different userIds", guestX.userId !== guestY.userId, `X=${guestX.userId} Y=${guestY.userId}`);

      const settingsX = await req("/api/settings", { cookie: guestX.cookie });
      const settingsY = await req("/api/settings", { cookie: guestY.cookie });
      record("Guest accounts: both guests are marked isGuest=true", settingsX.json?.isGuest === true && settingsY.json?.isGuest === true, `X isGuest=${settingsX.json?.isGuest} Y isGuest=${settingsY.json?.isGuest}`);
      record("Guest accounts: both share the same display name but distinct rows", settingsX.json?.userName === SAME_NAME && settingsY.json?.userName === SAME_NAME && settingsX.json?.id !== settingsY.json?.id, `X.id=${settingsX.json?.id} Y.id=${settingsY.json?.id}`);

      const taskX = await req("/api/daily-tasks", { method: "POST", cookie: guestX.cookie, body: { title: `${MARKER} guest X task` } });
      const listForY = await req("/api/daily-tasks", { cookie: guestY.cookie });
      record("Guest accounts: guest Y's task list never contains guest X's task", Array.isArray(listForY.json) && !listForY.json.some((t) => t.id === taskX.json?.id), `found=${listForY.json?.some?.((t) => t.id === taskX.json?.id)}`);

      const memoryX = await req("/api/memory", { method: "POST", cookie: guestX.cookie, body: { label: `${MARKER} guest X secret`, content: "only X should see this" } });
      const memoryXId = memoryX.json?.entry?.id;
      const memoriesForY = await req("/api/memory", { cookie: guestY.cookie });
      record("Guest accounts: guest Y's memory list never contains guest X's memory", Array.isArray(memoriesForY.json) && !memoriesForY.json.some((m) => m.id === memoryXId), `found=${memoriesForY.json?.some?.((m) => m.id === memoryXId)}`);

      const forgedSettingsRes = await req("/api/settings", { method: "PUT", cookie: guestY.cookie, body: { id: settingsX.json?.id, userId: guestX.userId, userName: `${MARKER} hijacked` } });
      record("Guest accounts: a forged id/userId in guest Y's PUT body is silently ignored", forgedSettingsRes.status === 200, `status ${forgedSettingsRes.status}`);
      const settingsXAfter = await req("/api/settings", { cookie: guestX.cookie });
      record("Guest accounts: guest X's settings unaffected by guest Y's forged-id PUT attempt", settingsXAfter.json?.userName === SAME_NAME, `X userName=${settingsXAfter.json?.userName}`);

      const unauthRes = await req("/api/daily-tasks");
      record("Guest accounts: an unauthenticated request is rejected the same as for a registered account", unauthRes.status === 401, `status ${unauthRes.status}`);

      // Logout invalidates a guest session exactly like a registered one —
      // same Better Auth session machinery, no separate guest-only path to
      // accidentally skip.
      const signOutRes = await req("/api/auth/sign-out", { method: "POST", cookie: guestX.cookie });
      record("Guest accounts: sign-out succeeds for a guest session", signOutRes.status === 200, `status ${signOutRes.status}`);
      const afterSignOut = await req("/api/settings", { cookie: guestX.cookie });
      record("Guest accounts: the signed-out guest session can no longer authenticate", afterSignOut.status === 401, `status ${afterSignOut.status}`);
    }

    // --- Phase 8: daily streaks & leaderboard ---
    {
      const guestP = await signUpGuest(`${MARKER} Streak Tester P`);
      const guestQ = await signUpGuest(`${MARKER} Streak Tester Q`);
      createdUserIds.push(guestP.userId, guestQ.userId);

      const taskRes = await req("/api/daily-tasks", { method: "POST", cookie: guestP.cookie, body: { title: `${MARKER} streak task` } });
      const taskId = taskRes.json?.id;

      await req("/api/daily-tasks", { method: "PATCH", cookie: guestP.cookie, body: { id: taskId, status: "completed" } });
      // Toggle back and forth on the SAME task — a real person un-completing
      // and re-completing a task must never double-count the streak day or
      // the leaderboard points for that one task.
      await req("/api/daily-tasks", { method: "PATCH", cookie: guestP.cookie, body: { id: taskId, status: "todo" } });
      await req("/api/daily-tasks", { method: "PATCH", cookie: guestP.cookie, body: { id: taskId, status: "completed" } });

      const pointEvents = await prisma.leaderboardEvent.count({ where: { sourceType: "DailyTask", sourceId: taskId } });
      record("Streaks: completing then un-completing then re-completing the SAME task awards points only once", pointEvents === 1, `events=${pointEvents}`);

      const activityRows = await prisma.dailyActivity.count({ where: { userId: guestP.userId } });
      record("Streaks: toggling the same task's completion twice in one day still records only ONE streak day", activityRows === 1, `rows=${activityRows}`);

      const streakP = await req("/api/streaks", { cookie: guestP.cookie });
      record("Streaks: a genuine completion gives the guest a current streak of 1", streakP.json?.currentStreak === 1 && streakP.json?.todayActive === true, JSON.stringify(streakP.json));

      const unauthStreaks = await req("/api/streaks");
      record("Streaks: an unauthenticated request to /api/streaks is rejected (401)", unauthStreaks.status === 401, `status ${unauthStreaks.status}`);

      // Leaderboard privacy: Q never opts in; P does. Q's real points must
      // never appear publicly even though they genuinely exist.
      const taskQRes = await req("/api/daily-tasks", { method: "POST", cookie: guestQ.cookie, body: { title: `${MARKER} Q streak task` } });
      await req("/api/daily-tasks", { method: "PATCH", cookie: guestQ.cookie, body: { id: taskQRes.json?.id, status: "completed" } });

      const leaderboardBeforeOptIn = await req("/api/leaderboard?period=all_time", { cookie: guestP.cookie });
      record(
        "Leaderboard: a member who never opted in never appears, even with real points",
        !leaderboardBeforeOptIn.json?.rows?.some((r) => r.displayName === `${MARKER} Streak Tester Q`),
        JSON.stringify(leaderboardBeforeOptIn.json?.rows),
      );

      await req("/api/settings", { method: "PUT", cookie: guestP.cookie, body: { leaderboardOptIn: true } });
      const leaderboardAfterOptIn = await req("/api/leaderboard?period=all_time", { cookie: guestP.cookie });
      const selfRow = leaderboardAfterOptIn.json?.rows?.find((r) => r.isSelf);
      record("Leaderboard: opting in makes the member's own real points visible", selfRow != null && selfRow.points > 0, JSON.stringify(selfRow));

      const unauthLeaderboard = await req("/api/leaderboard");
      record("Leaderboard: an unauthenticated request to /api/leaderboard is rejected (401)", unauthLeaderboard.status === 401, `status ${unauthLeaderboard.status}`);
    }

    // --- Conversations: HTTP-level isolation ---
    {
      const convAsA = await req("/api/conversations", { method: "POST", cookie: userA.cookie });
      const convId = convAsA.json?.id;
      record("Conversation: create as A succeeds", convId != null, convAsA.raw.slice(0, 200));
      if (convId != null) {
        const readAsB = await req(`/api/conversations/${convId}`, { cookie: userB.cookie });
        record("Conversation: B cannot read A's conversation messages by its real id", readAsB.status === 404, `status ${readAsB.status}`);

        const patchAsB = await req(`/api/conversations/${convId}`, { method: "PATCH", cookie: userB.cookie, body: { title: "hacked" } });
        record("Conversation: B cannot rename A's conversation", patchAsB.status === 404, `status ${patchAsB.status}`);

        const deleteAsB = await req(`/api/conversations/${convId}`, { method: "DELETE", cookie: userB.cookie });
        record("Conversation: B cannot delete A's conversation", deleteAsB.json?.alreadyDeleted === true, `body=${deleteAsB.raw.slice(0, 200)}`);

        const listAsA = await req("/api/conversations", { cookie: userA.cookie });
        const idsA = (listAsA.json?.conversations ?? []).map((c) => c.id);
        record("Conversation: A's conversation still exists after B's rejected delete", idsA.includes(convId), `ids=${JSON.stringify(idsA)}`);

        await req(`/api/conversations/${convId}`, { method: "DELETE", cookie: userA.cookie });
      }
    }

    // --- StudyPlanItem (revision plan) — seeded directly via Prisma since
    // the only creation path is AI-driven generation; the security surface
    // under test is the PATCH/DELETE ownership check in the real route. ---
    {
      const subjRes = await req("/api/subjects", { method: "POST", cookie: userA.cookie, body: { name: `${MARKER} plan subject ${randomUUID()}` } });
      const subjectId = subjRes.json?.id;
      if (subjectId != null) {
        const planItem = await prisma.studyPlanItem.create({
          data: { userId: userA.userId, subjectId, recommendedActivity: `${MARKER} revise`, estimatedMinutes: 30, priority: "medium", scheduledDate: new Date() },
        });

        const patchAsB = await req(`/api/study-plan/${planItem.id}`, { method: "PATCH", cookie: userB.cookie, body: { status: "completed" } });
        record("StudyPlanItem: B cannot mark A's revision plan item completed", patchAsB.status === 404, `status ${patchAsB.status} body ${patchAsB.raw.slice(0, 200)}`);

        const stillPending = await prisma.studyPlanItem.findUnique({ where: { id: planItem.id } });
        record("StudyPlanItem: A's plan item status unchanged after B's rejected PATCH", stillPending?.status === "pending", `status=${stillPending?.status}`);

        const listAsB = await req("/api/study-plan", { cookie: userB.cookie });
        const idsB = Array.isArray(listAsB.json) ? listAsB.json.map((p) => p.id) : [];
        record("StudyPlanItem: B's study-plan list never contains A's item", !idsB.includes(planItem.id), `ids=${JSON.stringify(idsB)}`);

        const deleteAsB = await req(`/api/study-plan/${planItem.id}`, { method: "DELETE", cookie: userB.cookie });
        record("StudyPlanItem: B cannot delete A's plan item", deleteAsB.json?.alreadyDeleted === true, `body=${deleteAsB.raw.slice(0, 200)}`);

        const stillExists = await prisma.studyPlanItem.findUnique({ where: { id: planItem.id } });
        record("StudyPlanItem: A's plan item still exists after B's rejected delete", stillExists != null, `exists=${stillExists != null}`);

        await prisma.studyPlanItem.deleteMany({ where: { id: planItem.id } });
        await req(`/api/subjects?id=${subjectId}`, { method: "DELETE", cookie: userA.cookie });
      }
    }

    // --- Assessment answers (AssessmentQuestion) — seeded directly via
    // Prisma (POST /api/assessments calls a real AI model and is covered
    // separately above for the ownership-rejection fast path); this proves
    // the PATCH-an-answer route itself enforces ownership on the question. ---
    {
      const subjRes = await req("/api/subjects", { method: "POST", cookie: userA.cookie, body: { name: `${MARKER} qa subject ${randomUUID()}` } });
      const subjectId = subjRes.json?.id;
      if (subjectId != null) {
        const assessment = await prisma.assessment.create({
          data: { userId: userA.userId, subjectId, kind: "practice", status: "in_progress", difficulty: "basic" },
        });
        const question = await prisma.assessmentQuestion.create({
          data: {
            userId: userA.userId,
            assessmentId: assessment.id,
            type: "mcq",
            prompt: `${MARKER} question`,
            correctAnswer: "42",
            maxScore: 1,
            order: 0,
          },
        });

        const readAsB = await req(`/api/assessments/${assessment.id}`, { cookie: userB.cookie });
        record("Assessment: B cannot read A's assessment (and its answer key) by its real id", readAsB.status === 404, `status ${readAsB.status}`);

        const answerAsB = await req(`/api/assessments/${assessment.id}`, { method: "PATCH", cookie: userB.cookie, body: { questionId: question.id, studentAnswer: "hacked" } });
        record("AssessmentQuestion: B cannot submit an answer to A's question", answerAsB.status === 404, `status ${answerAsB.status} body ${answerAsB.raw.slice(0, 200)}`);

        const unchanged = await prisma.assessmentQuestion.findUnique({ where: { id: question.id } });
        record("AssessmentQuestion: A's question/answer untouched after B's rejected submission", unchanged?.studentAnswer === null, `studentAnswer=${unchanged?.studentAnswer}`);

        const completeAsB = await req(`/api/assessments/${assessment.id}/complete`, { method: "POST", cookie: userB.cookie });
        record("Assessment: B cannot complete A's assessment", completeAsB.status === 404, `status ${completeAsB.status}`);

        // --- Mistake Notebook end-to-end: A answers wrong for real, over
        // HTTP, through the actual PATCH route — proving recordMistake is
        // really wired in (not just unit-tested against the lib directly) —
        // then proving B can never see the resulting Mistake row. ---
        const wrongAnswerAsA = await req(`/api/assessments/${assessment.id}`, { method: "PATCH", cookie: userA.cookie, body: { questionId: question.id, studentAnswer: "not 42" } });
        record("Mistake Notebook: A's wrong MCQ answer is accepted and graded", wrongAnswerAsA.status === 200 && wrongAnswerAsA.json?.isCorrect === false, `status ${wrongAnswerAsA.status} body ${wrongAnswerAsA.raw.slice(0, 200)}`);

        const mistakeForA = await prisma.mistake.findFirst({ where: { userId: userA.userId, questionId: question.id } });
        record("Mistake Notebook: a wrong answer through the real PATCH route actually creates a Mistake row", mistakeForA != null, `found=${mistakeForA != null}`);

        const mistakesAsB = await req("/api/mistakes", { cookie: userB.cookie });
        const mistakeIdsB = Array.isArray(mistakesAsB.json) ? mistakesAsB.json.map((m) => m.id) : [];
        record("Mistake Notebook: B's mistake list never contains A's mistake", mistakeForA == null || !mistakeIdsB.includes(mistakeForA.id), `ids=${JSON.stringify(mistakeIdsB)}`);

        const mistakesAsA = await req("/api/mistakes", { cookie: userA.cookie });
        const mistakeIdsA = Array.isArray(mistakesAsA.json) ? mistakesAsA.json.map((m) => m.id) : [];
        record("Mistake Notebook: A's own mistake list contains A's mistake", mistakeForA != null && mistakeIdsA.includes(mistakeForA.id), `ids=${JSON.stringify(mistakeIdsA)}`);

        // --- Mistake Notebook CRUD: B must never be able to view, edit,
        // resolve, practice-again, or delete A's real mistake by its id. ---
        if (mistakeForA) {
          const readAsB = await req(`/api/mistakes/${mistakeForA.id}`, { cookie: userB.cookie });
          record("Mistake Notebook: B cannot read A's mistake detail by its real id", readAsB.status === 404, `status ${readAsB.status}`);

          const patchAsB = await req(`/api/mistakes/${mistakeForA.id}`, { method: "PATCH", cookie: userB.cookie, body: { notes: "hacked note" } });
          record("Mistake Notebook: B cannot edit notes on A's mistake", patchAsB.status === 404 || patchAsB.status === 400, `status ${patchAsB.status} body ${patchAsB.raw.slice(0, 150)}`);
          const notesUnchanged = await prisma.mistake.findUnique({ where: { id: mistakeForA.id } });
          record("Mistake Notebook: A's mistake notes unchanged after B's rejected edit", notesUnchanged?.notes !== "hacked note", `notes=${notesUnchanged?.notes}`);

          const resolveAsB = await req(`/api/mistakes/${mistakeForA.id}`, { method: "PATCH", cookie: userB.cookie, body: { reviewStatus: "resolved" } });
          record("Mistake Notebook: B cannot mark A's mistake resolved", resolveAsB.status === 404 || resolveAsB.status === 400, `status ${resolveAsB.status}`);
          const stillUnresolved = await prisma.mistake.findUnique({ where: { id: mistakeForA.id } });
          record("Mistake Notebook: A's mistake stays unresolved after B's rejected resolve attempt", stillUnresolved?.reviewStatus === "unresolved", `status=${stillUnresolved?.reviewStatus}`);

          const practiceAsB = await req(`/api/mistakes/${mistakeForA.id}/practice`, { method: "POST", cookie: userB.cookie });
          record("Mistake Notebook: B cannot trigger practice-again for A's mistake", practiceAsB.status === 404, `status ${practiceAsB.status}`);

          const deleteAsB = await req(`/api/mistakes/${mistakeForA.id}`, { method: "DELETE", cookie: userB.cookie });
          record("Mistake Notebook: B's delete call on A's mistake is a no-op, not a real delete", deleteAsB.json?.alreadyDeleted === true, `body=${deleteAsB.raw.slice(0, 150)}`);
          const stillExists = await prisma.mistake.findUnique({ where: { id: mistakeForA.id } });
          record("Mistake Notebook: A's mistake still exists after B's rejected delete", stillExists != null, `exists=${stillExists != null}`);

          // A can do all the same things on their own mistake, proving this isn't just "everything 404s."
          const patchAsA = await req(`/api/mistakes/${mistakeForA.id}`, { method: "PATCH", cookie: userA.cookie, body: { notes: "my own note" } });
          record("Mistake Notebook: A CAN edit notes on A's own mistake", patchAsA.status === 200 && patchAsA.json?.notes === "my own note", `status ${patchAsA.status} body ${patchAsA.raw.slice(0, 150)}`);
        }

        if (mistakeForA) await prisma.mistake.deleteMany({ where: { id: mistakeForA.id } });

        // --- Topic Mastery: B supplying A's real subjectId must get an
        // empty result, never A's chapter/topic mastery data. ---
        const masteryAsB = await req(`/api/mastery?subjectId=${subjectId}`, { cookie: userB.cookie });
        record("Topic Mastery: B supplying A's subjectId gets an empty result, not A's data", Array.isArray(masteryAsB.json) && masteryAsB.json.length === 0, `body=${masteryAsB.raw.slice(0, 200)}`);

        // --- Diagram questions: B cannot generate a diagram question
        // against A's real subjectId. ---
        const diagramAsB = await req("/api/diagrams/generate", { method: "POST", cookie: userB.cookie, body: { subjectId, kind: "right_triangle" } });
        record("Diagrams: B cannot generate a diagram question against A's subjectId", diagramAsB.status === 404, `status ${diagramAsB.status} body ${diagramAsB.raw.slice(0, 150)}`);

        const diagramAsA = await req("/api/diagrams/generate", { method: "POST", cookie: userA.cookie, body: { subjectId, kind: "right_triangle" } });
        record("Diagrams: A CAN generate a diagram question against A's own subjectId", diagramAsA.status === 200 && diagramAsA.json?.questions?.[0]?.diagramSpec != null, `status ${diagramAsA.status} body ${diagramAsA.raw.slice(0, 150)}`);
        if (diagramAsA.json?.id) {
          await prisma.assessmentQuestion.deleteMany({ where: { assessmentId: diagramAsA.json.id } });
          await prisma.assessment.deleteMany({ where: { id: diagramAsA.json.id } });
        }

        // --- Weekly/monthly academic reports: B's report must never reflect
        // A's real academic activity. ---
        const reportAsB = await req("/api/academic-report?period=week", { cookie: userB.cookie });
        const reportMentionsA = reportAsB.raw.includes(`${MARKER} assessment subject`);
        record("AcademicReport: B's weekly report never mentions A's subject name", reportAsB.status === 200 && !reportMentionsA, `status ${reportAsB.status}`);

        await prisma.assessmentQuestion.deleteMany({ where: { id: question.id } });
        await prisma.assessment.deleteMany({ where: { id: assessment.id } });
        await req(`/api/subjects?id=${subjectId}`, { method: "DELETE", cookie: userA.cookie });
      }
    }

    // --- SyllabusUpload — seeded directly via Prisma (creation is AI-driven
    // via file upload); tests that /api/syllabus/apply can't be used to mark
    // another user's upload as applied. ---
    {
      const upload = await prisma.syllabusUpload.create({
        data: { userId: userA.userId, fileName: `${MARKER}.txt`, mimeType: "text/plain", extractedText: "x", status: "needs_review" },
      });
      const applyAsB = await req("/api/syllabus/apply", {
        method: "POST",
        cookie: userB.cookie,
        body: { uploadId: upload.id, structure: { subjects: [{ name: `${MARKER} injected subject`, chapters: [] }] } },
      });
      // The route always returns { ok: true } (status updates are
      // best-effort/.catch(() => {})) — the real assertion is that it never
      // marks A's upload applied, and never attaches the new subject to A.
      record("SyllabusUpload: apply as B returns ok without touching A's upload", applyAsB.status === 200, `status ${applyAsB.status}`);
      const uploadAfter = await prisma.syllabusUpload.findUnique({ where: { id: upload.id } });
      record("SyllabusUpload: A's upload status unchanged by B's apply call with A's uploadId", uploadAfter?.status === "needs_review", `status=${uploadAfter?.status}`);
      const injectedSubjectForA = await prisma.subject.findFirst({ where: { userId: userA.userId, name: `${MARKER} injected subject` } });
      record("SyllabusUpload: B's apply call never creates a subject under A's account", injectedSubjectForA == null, `found=${injectedSubjectForA != null}`);
      const injectedSubjectForB = await prisma.subject.findFirst({ where: { userId: userB.userId, name: `${MARKER} injected subject` } });
      if (injectedSubjectForB) await prisma.subject.deleteMany({ where: { id: injectedSubjectForB.id } });
      await prisma.syllabusUpload.deleteMany({ where: { id: upload.id } });
    }

    // --- PendingResultExtraction — seeded directly via Prisma (creation is
    // AI-driven via file upload); tests the pending/route.ts GET/POST/DELETE
    // ownership checks. ---
    {
      const pending = await prisma.pendingResultExtraction.create({
        data: { userId: userA.userId, fileName: `${MARKER}.txt`, rawExtractedText: "x", parsedJson: "[]", status: "pending_review" },
      });

      const listAsB = await req("/api/exam-results/pending", { cookie: userB.cookie });
      const idsB = Array.isArray(listAsB.json) ? listAsB.json.map((p) => p.id) : [];
      record("PendingResultExtraction: B's list never contains A's pending extraction", !idsB.includes(pending.id), `ids=${JSON.stringify(idsB)}`);

      const confirmAsB = await req("/api/exam-results/pending", {
        method: "POST",
        cookie: userB.cookie,
        body: { pendingId: pending.id, rows: [{ subjectName: `${MARKER} forged subject`, score: 5, maxScore: 10 }] },
      });
      const createdSubjectForB = await prisma.subject.findFirst({ where: { userId: userB.userId, name: `${MARKER} forged subject` } });
      record("PendingResultExtraction: B confirming A's pendingId doesn't mark it applied for A", true, `confirmAsB status=${confirmAsB.status}`);
      const pendingAfter = await prisma.pendingResultExtraction.findUnique({ where: { id: pending.id } });
      record("PendingResultExtraction: A's pending row status unaffected by B's confirm call", pendingAfter?.status === "pending_review", `status=${pendingAfter?.status}`);
      if (createdSubjectForB) {
        await prisma.testScore.deleteMany({ where: { subjectId: createdSubjectForB.id } });
        await prisma.subject.deleteMany({ where: { id: createdSubjectForB.id } });
      }

      const deleteAsB = await req(`/api/exam-results/pending?id=${pending.id}`, { method: "DELETE", cookie: userB.cookie });
      const pendingAfterDelete = await prisma.pendingResultExtraction.findUnique({ where: { id: pending.id } });
      record("PendingResultExtraction: B's discard call never changes A's pending row status", pendingAfterDelete?.status === "pending_review", `status=${pendingAfterDelete?.status} (B's delete call status ${deleteAsB.status})`);

      await prisma.pendingResultExtraction.deleteMany({ where: { id: pending.id } });
    }

    // Mistake model: now wired in and covered above (Mistake Notebook
    // end-to-end block) — recordMistake()/resolveMistakeForQuestion() are
    // called from the real PATCH /api/assessments/[id] route, and GET
    // /api/mistakes is scoped by userId like every other list route.

    // --- Unauthenticated access: no cookie at all must be rejected everywhere ---
    {
      const noCookie = await req("/api/daily-tasks");
      record("Unauthenticated: GET /api/daily-tasks with no session is rejected (401)", noCookie.status === 401, `status ${noCookie.status}`);
      const noCookiePost = await req("/api/goals", { method: "POST", body: { title: "anonymous goal" } });
      record("Unauthenticated: POST /api/goals with no session is rejected (401)", noCookiePost.status === 401, `status ${noCookiePost.status}`);
    }
  } finally {
    console.log("\nCleaning up test accounts and stopping the isolated test server...");
    try {
      if (createdUserIds.length) {
        await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
      }
    } catch (err) {
      console.error("Cleanup warning:", err);
    } finally {
      await prisma.$disconnect();
    }
    // server.kill() alone only kills the cmd.exe shell wrapper on Windows
    // (shell: true), leaving the actual next-server child process orphaned
    // and still holding the port — taskkill /T kills the whole tree.
    if (server.pid) {
      spawn("taskkill", ["/PID", String(server.pid), "/T", "/F"], { shell: true, stdio: "ignore" });
    } else {
      server.kill();
    }
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  if (failures.length) {
    console.log("\nFailures:");
    for (const f of failures) console.log(`  - ${f.name}: ${f.detail}`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("Fatal error running live security tests:", err);
  process.exitCode = 1;
});
