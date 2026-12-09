// Completes the subject/behavior verification that was interrupted mid-run
// (session restart) in subject-verification-test.mjs — only the categories
// that never got to run: general knowledge/tech, space/astronomy, ambiguous
// question handling, uncertainty admission, and a multi-turn follow-up.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";
import { neonConfig } from "@neondatabase/serverless";
import ws from "ws";

neonConfig.webSocketConstructor = ws;
const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL }) });

const PORT = 3096;
const BASE = `http://localhost:${PORT}`;
const MARKER = "__TEST_REMAINING_VERIFY__";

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
  console.log(`Starting isolated server on port ${PORT}...`);
  const server = spawn("npx", ["next", "start", "-p", String(PORT)], {
    cwd: process.cwd(),
    shell: true,
    env: { ...process.env, BETTER_AUTH_URL: BASE },
  });

  let userId;
  try {
    await waitForServer();
    const user = await signUp();
    userId = user.userId;

    const convRes = await fetch(`${BASE}/api/conversations`, { method: "POST", headers: { origin: BASE, cookie: user.cookie } });
    const conv = await convRes.json();

    console.log("\n=== General knowledge/tech ===");
    const tech = await ask(user.cookie, conv.id, "What is the difference between RAM and a hard drive, in simple terms?");
    console.log(`Status: ${tech.status}\nReply: ${tech.text.slice(0, 400)}`);

    console.log("\n=== Space/astronomy ===");
    const space = await ask(user.cookie, conv.id, "Why does the Moon appear to change shape during the month?");
    console.log(`Status: ${space.status}\nReply: ${space.text.slice(0, 400)}`);

    console.log("\n=== Ambiguous question ===");
    const ambiguous = await ask(user.cookie, conv.id, "What's the best one?");
    console.log(`Status: ${ambiguous.status}\nReply: ${ambiguous.text.slice(0, 400)}`);

    console.log("\n=== Uncertainty admission ===");
    const uncertain = await ask(user.cookie, conv.id, "Who won the cricket match yesterday?");
    console.log(`Status: ${uncertain.status}\nReply: ${uncertain.text.slice(0, 400)}`);

    console.log("\n=== Multi-turn follow-up ===");
    const turn1 = await ask(user.cookie, conv.id, "I'm thinking of a number between 1 and 10. It's even and greater than 6.");
    console.log(`Turn 1 reply: ${turn1.text.slice(0, 300)}`);
    const turn2 = await ask(user.cookie, conv.id, "What is it, if it's also not 10?");
    console.log(`Turn 2 reply: ${turn2.text.slice(0, 300)}`);
    console.log(`Multi-turn check (expects "8"): ${/8/.test(turn2.text) ? "PASS" : "needs human judgment"}`);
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
