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

export async function isOllamaAvailable(): Promise<boolean> {
  try {
    const res = await fetch(`${OLLAMA_HOST}/api/tags`, { signal: AbortSignal.timeout(2000) });
    return res.ok;
  } catch {
    return false;
  }
}
