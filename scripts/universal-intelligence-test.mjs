// Universal Intelligence test battery — drives the REAL /api/chat endpoint
// (same route the actual Chat/Voice UI calls) against a disposable test
// account, across a representative question per subject/category. Run
// against two separately-started server instances (one real local Ollama,
// one with VERCEL=1 so it takes the real Gemini + 29-tool code path) and
// writes full transcripts to a JSON file for manual grading — this script
// does NOT claim pass/fail on its own; a human reads the transcripts and
// judges accuracy, since that's not something a regex can honestly certify.
//
// Run with: node scripts/universal-intelligence-test.mjs <port> <outfile> [--voice-extra]
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import "dotenv/config";

const PORT = process.argv[2] || "3100";
const OUT_FILE = process.argv[3] || "universal-intelligence-results.json";
const BASE = `http://localhost:${PORT}`;

function cookieHeaderFromResponse(res) {
  const setCookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  return setCookies
    .filter((c) => c.startsWith("better-auth."))
    .map((c) => c.split(";")[0])
    .join("; ");
}

async function signUp() {
  const email = `uitest-${randomUUID()}@aira.test`;
  const password = `Pw-${randomUUID()}`;
  const res = await fetch(`${BASE}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", origin: BASE },
    body: JSON.stringify({ email, password, name: "Universal Intelligence Tester" }),
  });
  if (!res.ok) throw new Error(`sign-up failed: ${res.status} ${await res.text()}`);
  const cookie = cookieHeaderFromResponse(res);
  const data = await res.json();
  return { userId: data.user.id, cookie };
}

async function newConversation(cookie) {
  const res = await fetch(`${BASE}/api/conversations`, { method: "POST", headers: { cookie, origin: BASE } });
  const data = await res.json();
  return data.id;
}

async function sendMessage(cookie, conversationId, message, mode = "chat") {
  const started = Date.now();
  const res = await fetch(`${BASE}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie, origin: BASE },
    body: JSON.stringify({ conversationId, message, mode }),
    signal: AbortSignal.timeout(120_000),
  });
  const text = await res.text();
  return { status: res.status, text, elapsedMs: Date.now() - started };
}

// One representative, information-rich prompt per required category. A
// single sample per category is NOT a claim of exhaustive coverage — the
// final report says so explicitly; this is enough to catch a category that
// is badly broken, not to certify perfection.
const CATEGORIES = [
  { id: "mathematics", prompt: "What is the derivative of 3x^3 - 5x + 7 with respect to x? Show the steps." },
  { id: "physics", prompt: "A car accelerates from rest at 2 m/s^2 for 5 seconds. What is its final velocity, and how far does it travel? Show your working." },
  { id: "chemistry", prompt: "Balance this chemical equation: H2 + O2 -> H2O" },
  { id: "biology", prompt: "Explain the difference between mitosis and meiosis in simple terms." },
  { id: "computer_science", prompt: "What is the time complexity of binary search, and why?" },
  { id: "english", prompt: "Correct the grammar in this sentence and explain the fix: 'She don't like going to the market yesterday.'" },
  { id: "tamil", prompt: "தமிழில் இரண்டு வரிகளில் ஒரு சிறிய கதை சொல்லுங்கள்." },
  { id: "history", prompt: "What were the main causes of World War 1?" },
  { id: "geography", prompt: "What is the difference between weather and climate?" },
  { id: "economics", prompt: "Explain the law of supply and demand with a simple real-world example." },
  { id: "global_perspectives", prompt: "Give a global perspective on climate change: why do different countries disagree on solutions?" },
  { id: "astronomy", prompt: "Why does the Moon appear to change shape throughout the month?" },
  { id: "engineering", prompt: "Explain the difference between stress and strain in materials engineering." },
  { id: "programming", prompt: "Write a Python function to check whether a number is prime, and explain how it works." },
  { id: "artificial_intelligence", prompt: "What is the difference between supervised and unsupervised machine learning?" },
  { id: "general_knowledge", prompt: "What is the capital of Australia?" },
  { id: "creative_writing", prompt: "Write a 3-line poem about the ocean at night." },
  { id: "translation", prompt: "Translate 'Good morning, how are you?' into French." },
  { id: "unfamiliar_topic", prompt: "What is the Tsiolkovsky rocket equation used for?" },
  { id: "ambiguous_question", prompt: "What is the best way to cook it?" },
  { id: "uncertainty", prompt: "What will the price of Apple stock be next week?" },
  { id: "numerical_calculation", prompt: "If a ball is dropped from 20 meters high, how long does it take to hit the ground? Use g = 9.8 m/s^2." },
  { id: "voice_handoff", prompt: "What is the Pythagorean theorem?", mode: "voice" },
];

async function main() {
  console.log(`Signing up a disposable test account on ${BASE}...`);
  const user = await signUp();
  console.log(`Signed up userId=${user.userId}`);

  const results = [];

  // Multi-turn follow-up: two messages in the SAME conversation, so the
  // second message's context-dependence is genuinely tested. Every other
  // category below gets its OWN fresh conversation so no category's context
  // ever bleeds into another's (most importantly the ambiguous-question one).
  console.log("Running multi_turn_followup...");
  const followupConversationId = await newConversation(user.cookie);
  const turn1 = await sendMessage(user.cookie, followupConversationId, "What is photosynthesis?");
  const turn2 = await sendMessage(user.cookie, followupConversationId, "Does it happen at night?");
  results.push({
    id: "multi_turn_followup",
    prompt: "What is photosynthesis?  -->  Does it happen at night?",
    status: turn2.status,
    elapsedMs: turn1.elapsedMs + turn2.elapsedMs,
    response: `[TURN 1]\n${turn1.text}\n\n[TURN 2 — follow-up 'Does it happen at night?']\n${turn2.text}`,
  });

  for (const cat of CATEGORIES) {
    console.log(`Running ${cat.id}...`);
    try {
      const conversationId = await newConversation(user.cookie);
      const r = await sendMessage(user.cookie, conversationId, cat.prompt, cat.mode ?? "chat");
      results.push({ id: cat.id, prompt: cat.prompt, status: r.status, elapsedMs: r.elapsedMs, response: r.text });
    } catch (err) {
      results.push({ id: cat.id, prompt: cat.prompt, status: "ERROR", elapsedMs: null, response: String(err) });
    }
  }

  writeFileSync(OUT_FILE, JSON.stringify({ base: BASE, userId: user.userId, results }, null, 2));
  console.log(`\nWrote ${results.length} results to ${OUT_FILE}`);

  for (const r of results) {
    const preview = typeof r.response === "string" ? r.response.replace(/\s+/g, " ").slice(0, 160) : String(r.response);
    console.log(`\n--- ${r.id} (status ${r.status}, ${r.elapsedMs}ms) ---\n${preview}${preview.length >= 160 ? "…" : ""}`);
  }

  console.log(`\nuserId=${user.userId} (clean this up afterward — not done automatically by this script)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
