const OLLAMA_HOST = process.env.OLLAMA_HOST ?? "http://localhost:11434";
const OLLAMA_MODEL = process.env.OLLAMA_MODEL ?? "llama3.2:3b";
const OLLAMA_VISION_MODEL = process.env.OLLAMA_VISION_MODEL ?? "moondream";
const OLLAMA_NUM_CTX = Number(process.env.OLLAMA_NUM_CTX ?? 4096);

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
  images?: string[]; // base64, no data: prefix
};

export async function* streamOllamaChat(
  messages: ChatMessage[],
  opts?: { signal?: AbortSignal; vision?: boolean },
): AsyncGenerator<string> {
  const model = opts?.vision ? OLLAMA_VISION_MODEL : OLLAMA_MODEL;

  const res = await fetch(`${OLLAMA_HOST}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages,
      stream: true,
      // keeps the model resident between requests instead of reloading it
      // from disk on every turn, which otherwise dominates response latency
      keep_alive: "30m",
      options: { num_ctx: OLLAMA_NUM_CTX },
    }),
    signal: opts?.signal,
  });

  if (!res.ok || !res.body) {
    throw new Error(`Ollama request failed: ${res.status} ${await res.text().catch(() => "")}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.trim()) continue;
      const parsed = JSON.parse(line) as { message?: { content?: string }; done?: boolean };
      if (parsed.message?.content) {
        yield parsed.message.content;
      }
    }
  }
}

export type ReminderIntent = {
  text: string;
  whenIso: string;
  repeat: "once" | "daily" | "weekly";
  channel: "app" | "whatsapp";
};

const REMINDER_TOOL = {
  type: "function",
  function: {
    name: "schedule_reminder",
    description: "Schedule a reminder for the user, optionally delivered via WhatsApp.",
    parameters: {
      type: "object",
      properties: {
        text: { type: "string", description: "What to remind the user about" },
        when_iso: { type: "string", description: "ISO 8601 date-time for when the reminder should fire" },
        repeat: { type: "string", enum: ["once", "daily", "weekly"] },
        channel: { type: "string", enum: ["app", "whatsapp"] },
      },
      required: ["text", "when_iso"],
    },
  },
};

/**
 * Uses Ollama's native tool-calling (non-streaming) to turn a natural-language
 * reminder request into a structured spec. Returns null if the model didn't
 * call the tool (i.e. it decided this wasn't actually a reminder request).
 */
export async function extractReminderIntent(userMessage: string, nowIso: string): Promise<ReminderIntent | null> {
  const res = await fetch(`${OLLAMA_HOST}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      stream: false,
      messages: [
        {
          role: "system",
          content: `The current date and time is ${nowIso}. If the user is asking to be reminded of something, call schedule_reminder with a precise ISO 8601 when_iso computed from the current time. Only call the tool if this is genuinely a reminder request.`,
        },
        { role: "user", content: userMessage },
      ],
      tools: [REMINDER_TOOL],
      options: { num_ctx: OLLAMA_NUM_CTX },
    }),
    signal: AbortSignal.timeout(20000),
  });

  if (!res.ok) return null;
  const data = await res.json();
  const call = data?.message?.tool_calls?.[0];
  if (!call || call.function?.name !== "schedule_reminder") return null;

  const args = call.function.arguments;
  if (!args?.text || !args?.when_iso) return null;
  const when = new Date(args.when_iso);
  if (Number.isNaN(when.getTime())) return null;

  return {
    text: String(args.text),
    whenIso: when.toISOString(),
    repeat: ["once", "daily", "weekly"].includes(args.repeat) ? args.repeat : "once",
    channel: args.channel === "whatsapp" ? "whatsapp" : "app",
  };
}

export async function isOllamaAvailable(): Promise<boolean> {
  try {
    const res = await fetch(`${OLLAMA_HOST}/api/tags`, { signal: AbortSignal.timeout(2000) });
    return res.ok;
  } catch {
    return false;
  }
}
