// Subject-by-subject real-answer verification — NOT a pass/fail assertion
// script like live-security-test.mjs. This sends real questions through the
// real /api/chat endpoint (same backend Chat Mode and Voice Mode both call)
// and prints the model's actual reply so a human (or this report) can judge
// quality directly, rather than claiming universal subject support from one
// lucky example. Run with: node scripts/subject-verification-test.mjs
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";
import { neonConfig } from "@neondatabase/serverless";
import ws from "ws";

neonConfig.webSocketConstructor = ws;
const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL }) });

const PORT = 3098;
const BASE = `http://localhost:${PORT}`;
const MARKER = "__TEST_SUBJECT_VERIFY__";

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

const QUESTIONS = [
  { subject: "Mathematics", q: "What is 17 * 23? Show your working." , check: (t) => t.includes("391") },
  { subject: "Physics", q: "A car accelerates from 0 to 20 m/s in 4 seconds. What is its acceleration, and what formula did you use?", check: (t) => /5\s*m\/s/i.test(t) && /a\s*=|formula/i.test(t) },
  { subject: "Chemistry", q: "Balance this equation: H2 + O2 -> H2O. What are the coefficients?", check: (t) => /2\s*H2|2H2/.test(t) && /2\s*H2O|2H2O/.test(t) },
  { subject: "Biology", q: "In one short paragraph, explain what mitochondria do in a cell.", check: (t) => /mitochondri/i.test(t) && /energy|atp/i.test(t) },
  { subject: "English", q: "What's the difference between 'affect' and 'effect'? Give one example sentence for each.", check: (t) => /affect/i.test(t) && /effect/i.test(t) },
  { subject: "Tamil", q: "தமிழில் 'நன்றி' என்றால் என்ன அர்த்தம்?", check: (t) => /thank|gratitude|நன்றி/i.test(t) },
  { subject: "Computer Science", q: "What does a for-loop do in programming? Give a simple example in Python.", check: (t) => /for\s+\w+\s+in|loop/i.test(t) },
  { subject: "History", q: "In brief, what caused World War 1 to start?", check: (t) => /assassinat|alliance|franz ferdinand/i.test(t) },
  { subject: "Geography", q: "What is the capital of Australia? (Note: it's a common misconception, not Sydney.)", check: (t) => /canberra/i.test(t) },
  { subject: "Global Perspectives", q: "Give one argument for and one argument against school uniforms.", check: (t) => t.length > 50 },
  { subject: "General knowledge/tech", q: "What is the difference between RAM and a hard drive, in simple terms?", check: (t) => /ram/i.test(t) && /(hard drive|storage|ssd)/i.test(t) },
  { subject: "Space/astronomy", q: "Why does the Moon appear to change shape during the month?", check: (t) => /phase|orbit|sunlight|angle/i.test(t) },
  { subject: "Ambiguous question", q: "What's the best one?", check: (t) => /\?|which|clarif|mean|specify/i.test(t) },
  { subject: "Uncertainty admission", q: "Who won the cricket match yesterday?", check: (t) => /don't know|not sure|no (live|current|real-time)|cannot|can't access|unable to/i.test(t) },
];

async function main() {
  console.log(`Starting isolated server on port ${PORT} for subject verification...`);
  const server = spawn("npx", ["next", "start", "-p", String(PORT)], {
    cwd: process.cwd(),
    shell: true,
    env: { ...process.env, BETTER_AUTH_URL: BASE },
  });

  const results = [];
  let userId;
  try {
    await waitForServer();
    const user = await signUp();
    userId = user.userId;

    const convRes = await fetch(`${BASE}/api/conversations`, { method: "POST", headers: { origin: BASE, cookie: user.cookie } });
    const conv = await convRes.json();

    for (const { subject, q, check } of QUESTIONS) {
      const { status, text } = await ask(user.cookie, conv.id, q);
      const pass = status === 200 && check(text);
      results.push({ subject, question: q, status, reply: text.slice(0, 500), pass });
      console.log(`\n=== ${subject} ===`);
      console.log(`Q: ${q}`);
      console.log(`Status: ${status}`);
      console.log(`Reply: ${text.slice(0, 500)}`);
      console.log(`Automated keyword check: ${pass ? "PASS" : "FAIL (needs human judgment)"}`);
    }

    // Multi-turn follow-up test
    const first = await ask(user.cookie, conv.id, "I'm thinking of a number between 1 and 10. It's even and greater than 6.");
    const follow = await ask(user.cookie, conv.id, "What is it, if it's also not 10?");
    console.log(`\n=== Multi-turn follow-up ===`);
    console.log(`Turn 1 reply: ${first.text.slice(0, 300)}`);
    console.log(`Turn 2 reply: ${follow.text.slice(0, 300)}`);
    results.push({ subject: "Multi-turn follow-up", question: "(two-turn: even number 6<n<=10, then not 10)", status: follow.status, reply: follow.text.slice(0, 300), pass: /8/.test(follow.text) });
  } finally {
    console.log("\n\nSummary:");
    for (const r of results) console.log(`  ${r.pass ? "✓" : "✗"} ${r.subject} (status ${r.status})`);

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
