// Phase 9 — trusted-backend relay for tool calls made during a real-time
// Gemini Live voice session. The browser holds the direct Live connection
// (for latency), so when Gemini emits a function call, the browser POSTs
// {toolName, args} to /api/realtime/tool (src/app/api/realtime/tool/route.ts),
// which calls executeRealtimeTool below — the ONLY place a realtime tool
// call actually touches Prisma. The browser never executes a tool itself.
//
// This reuses createAiraTools(userId) exactly as Chat Mode's Gemini
// tool-calling path does (src/lib/ollama.ts) — same validation, same
// per-tool ownership checks, same dedup map. No business logic is
// duplicated here; this is purely a name -> tool lookup + validate + call.
import { randomUUID } from "crypto";
import { asSchema } from "ai";
import { createAiraTools } from "@/lib/aiTools";

export type RealtimeToolResult = { ok: false; error: string } | ({ ok: true } & Record<string, unknown>);

type AnyAiraTool = {
  inputSchema: Parameters<typeof asSchema>[0];
  execute: (args: unknown, opts: { toolCallId: string; messages: unknown[] }) => Promise<unknown>;
};

// Phase 9.1 — Chat Mode's dedup (src/lib/aiTools.ts's `dedupedWrite`) is
// scoped to ONE createAiraTools() call, i.e. one /api/chat request's whole
// multi-step tool loop. The realtime relay has no equivalent boundary —
// every tool call from a Live session is its own independent HTTP request,
// each building a fresh createAiraTools() with an empty dedup map — so a
// model that calls the same create_* tool twice in a row (retry, a
// momentary repeat) would create two rows with nothing to catch it.
// Scoped deliberately narrow: only tool names that actually create a new
// row risk a literal duplicate; update/complete/postpone tools are already
// idempotent against the same target id, and deduping a READ would return
// a stale "skipped" response instead of the data the model actually needs.
// Module-scoped, so protection only lasts for this server instance's warm
// lifetime — an honest limitation, not a cross-instance guarantee.
const recentCreateCalls = new Map<string, number>();
const CREATE_DEDUP_WINDOW_MS = 8_000;

function isDuplicateCreateCall(userId: string, toolName: string, args: unknown): boolean {
  if (!toolName.startsWith("create_")) return false;
  const now = Date.now();
  for (const [k, expiresAt] of recentCreateCalls) {
    if (expiresAt <= now) recentCreateCalls.delete(k);
  }
  const key = `${userId}:${toolName}:${JSON.stringify(args)}`;
  if (recentCreateCalls.has(key)) return true;
  recentCreateCalls.set(key, now + CREATE_DEDUP_WINDOW_MS);
  return false;
}

/**
 * `userId` comes ONLY from this function's parameter, which the caller
 * (the /api/realtime/tool route) resolves via requireUserId() before
 * calling here. Any `userId`/owner-looking field inside `rawArgs` is
 * validated away by each tool's own schema (none of the 29 schemas declare
 * such a field) and is never read — a forged id inside the model's own
 * tool-call arguments has zero effect on which account's data gets touched.
 */
export async function executeRealtimeTool(userId: string, toolName: string, rawArgs: unknown): Promise<RealtimeToolResult> {
  const tools = createAiraTools(userId) as unknown as Record<string, AnyAiraTool>;

  const tool = tools[toolName];
  if (!tool) {
    return { ok: false, error: `Unknown tool: ${toolName}` };
  }

  const schema = asSchema(tool.inputSchema);
  const validated = schema.validate ? await schema.validate(rawArgs ?? {}) : ({ success: true, value: rawArgs } as const);
  if (!validated.success) {
    return { ok: false, error: `Invalid arguments for ${toolName}: ${validated.error.message}` };
  }

  if (isDuplicateCreateCall(userId, toolName, validated.value)) {
    return { ok: false, error: "This exact action was just performed a moment ago — skipped a duplicate repeat." };
  }

  try {
    const result = await tool.execute(validated.value, { toolCallId: randomUUID(), messages: [] });
    return (result ?? { ok: true }) as RealtimeToolResult;
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Tool execution failed." };
  }
}
