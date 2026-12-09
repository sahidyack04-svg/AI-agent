// Verifies the PRODUCTION path (Gemini + real tool-calling via createAiraTools)
// actually works end-to-end: general knowledge, a general tool call, and an
// academic tool call — not just the local Ollama path tested separately.
// VERCEL=1 forces src/lib/ollama.ts's ON_VERCEL branch locally without
// deploying (an established trick already used earlier in this project).
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";
import { neonConfig } from "@neondatabase/serverless";
import ws from "ws";

neonConfig.webSocketConstructor = ws;
const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL }) });

const PORT = 3097;
const BASE = `http://localhost:${PORT}`;
const MARKER = "__TEST_GEMINI_VERIFY__";

function cookieHeaderFromResponse(res) {
  const setCookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  return setCookies.filter((c) => c.startsWith("better-auth.")).map((c) => c.split(";")[0]).join("; ");
}

async function waitForServer(maxWaitMs = 60_000) {
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    try {
      const res = await fetch(`${BASE}/sign-in`);
      if (res.status < 500) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("Server did not become ready in time");
}

async function signUp() {
  const email = `${MARKER.toLowerCase()}-${randomUUID()}@aira.test`;
  const password = `Pw-${randomUUID()}`;
  const res = await fetch(`${BASE}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", origin: BASE },
    body: JSON.stringify({ email, password, name: MARKER }),
  });
  if (!res.ok) throw new Error(`sign-up failed: ${res.status} ${await res.text()}`);
  const cookie = cookieHeaderFromResponse(res);
  const data = await res.json();
  return { userId: data.user.id, cookie };
}

async function ask(cookie, conversationId, message) {
  const res = await fetch(`${BASE}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", origin: BASE, cookie },
    body: JSON.stringify({ conversationId, message }),
  });
  const text = await res.text();
  return { status: res.status, text };
}

async function main() {
  console.log(`Starting isolated server on port ${PORT} with VERCEL=1 (Gemini + tool-calling path)...`);
  const server = spawn("npx", ["next", "start", "-p", String(PORT)], {
    cwd: process.cwd(),
    shell: true,
    env: { ...process.env, BETTER_AUTH_URL: BASE, VERCEL: "1" },
  });

  let userId;
  try {
    await waitForServer();
    const user = await signUp();
    userId = user.userId;

    const convRes = await fetch(`${BASE}/api/conversations`, { method: "POST", headers: { origin: BASE, cookie: user.cookie } });
    const conv = await convRes.json();

    console.log("\n=== General knowledge on Gemini path ===");
    const gk = await ask(user.cookie, conv.id, "What is the capital of Japan?");
    console.log(`Status: ${gk.status}\nReply: ${gk.text.slice(0, 300)}`);

    console.log("\n=== General tool call: get_tasks (empty list expected) ===");
    const taskQ = await ask(user.cookie, conv.id, "Do I have any tasks for today?");
    console.log(`Status: ${taskQ.status}\nReply: ${taskQ.text.slice(0, 400)}`);

    // Seed a real subject so get_academic_profile has something real to report.
    const subject = await prisma.subject.create({ data: { userId, name: `${MARKER} Chemistry`, confirmed: true } });

    console.log("\n=== Academic tool call: get_academic_profile ===");
    const academicQ = await ask(user.cookie, conv.id, "What subjects do I have saved in my academic profile?");
    console.log(`Status: ${academicQ.status}\nReply: ${academicQ.text.slice(0, 400)}`);
    const mentionsRealSubject = academicQ.text.includes("Chemistry");
    console.log(`Mentions the real seeded subject name: ${mentionsRealSubject}`);

    // google_search grounding was investigated (@ai-sdk/google's
    // googleTools.googleSearch) and attempted, but combining it with the 29
    // existing function tools caused EVERY reply in this conversation to
    // come back empty — a real regression. It was reverted; this question
    // now checks the model honestly admits it has no real-time access,
    // which is the fallback behavior without that tool.
    console.log("\n=== Time-sensitive question without search (expect an honest 'I don't know') ===");
    const searchQ = await ask(user.cookie, conv.id, "What is the most recent stable version number of the Next.js framework, as of right now?");
    console.log(`Status: ${searchQ.status}\nReply: ${searchQ.text.slice(0, 600)}`);

    await prisma.subject.deleteMany({ where: { id: subject.id } });
  } finally {
    if (userId) await prisma.user.deleteMany({ where: { id: userId } }).catch(() => {});
    await prisma.$disconnect();
    if (server.pid) spawn("taskkill", ["/PID", String(server.pid), "/T", "/F"], { shell: true, stdio: "ignore" });
    else server.kill();
  }
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exitCode = 1;
});
