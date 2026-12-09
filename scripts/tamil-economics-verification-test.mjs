// Tamil accuracy battery (6 categories per the Phase 3.1 spec) + Economics,
// run against the PRODUCTION Gemini path (VERCEL=1) since that's what real
// users get. Prints real transcripts — no pass/fail claim, human/report
// judgment required, per "do not claim perfect Tamil support."
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";
import { neonConfig } from "@neondatabase/serverless";
import ws from "ws";

neonConfig.webSocketConstructor = ws;
const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL }) });

const PORT = 3095;
const BASE = `http://localhost:${PORT}`;
const MARKER = "__TEST_TAMIL_ECON__";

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
  { category: "Tamil question and answer", q: "தமிழ்நாட்டின் தலைநகரம் எது?" },
  { category: "Tamil-to-English explanation", q: "'பொறுமை' என்ற தமிழ் வார்த்தையை ஆங்கிலத்தில் விளக்கவும்." },
  { category: "English-to-Tamil explanation", q: "Explain in Tamil what photosynthesis is, in simple words." },
  { category: "Tamil grammar", q: "'நான் பள்ளிக்கு செல்கிறேன்' இந்த வாக்கியத்தில் எது வினைச்சொல்?" },
  { category: "Tamil school-subject question", q: "தமிழில் எழுத்துக்கள் எத்தனை வகைப்படும்?" },
  { category: "Mixed Tamil-English question", q: "Can you explain 'சூரிய குடும்பம்' (solar system) in simple English?" },
  { category: "Economics (general knowledge subject)", q: "What is the difference between inflation and deflation, in simple terms?" },
  { category: "Economics (calculation)", q: "If a shirt costs $40 and is on a 25% discount, what is the final price? Show your working." },
];

async function main() {
  console.log(`Starting isolated server on port ${PORT} with VERCEL=1 (Gemini path)...`);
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

    for (const { category, q } of QUESTIONS) {
      const { status, text } = await ask(user.cookie, conv.id, q);
      console.log(`\n=== ${category} ===`);
      console.log(`Q: ${q}`);
      console.log(`Status: ${status}`);
      console.log(`Reply: ${text.slice(0, 500)}`);
    }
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
