import { prisma } from "@/lib/db";
import { streamOllamaChat, isOllamaAvailable, type ChatMessage } from "@/lib/ollama";

function buildSystemPrompt(): string {
  const now = new Date();
  return `You are AIRA, a personal AI assistant for a single user.
The current date and time is: ${now.toString()}. Trust this value for any question
about the date, day, or time — never guess or estimate it.
Be concise and accurate. If you don't know something (like live weather, class
schedules, or calendar data) and it hasn't been given to you in this prompt, say so
plainly instead of guessing or inventing an answer. Use any "known facts about the
user" provided to you, but don't mention that you were given them explicitly.`;
}

const HISTORY_LIMIT = 20;

export async function POST(req: Request) {
  const { message } = (await req.json()) as { message?: string };
  if (!message || typeof message !== "string" || !message.trim()) {
    return new Response(JSON.stringify({ error: "message is required" }), { status: 400 });
  }

  const available = await isOllamaAvailable();
  if (!available) {
    return new Response(
      JSON.stringify({
        error:
          "Ollama isn't reachable at localhost:11434. Start it with 'ollama serve' and make sure the model is pulled.",
      }),
      { status: 503 },
    );
  }

  await prisma.conversationMessage.create({ data: { role: "user", content: message } });

  const recentHistory = await prisma.conversationMessage.findMany({
    orderBy: { createdAt: "desc" },
    take: HISTORY_LIMIT,
  });
  const pinnedMemory = await prisma.memoryEntry.findMany({ where: { pinned: true } });

  const memoryBlock = pinnedMemory.length
    ? `Known facts about the user:\n${pinnedMemory.map((m) => `- ${m.label}: ${m.content}`).join("\n")}`
    : "";

  const messages: ChatMessage[] = [
    { role: "system", content: [buildSystemPrompt(), memoryBlock].filter(Boolean).join("\n\n") },
    ...recentHistory
      .reverse()
      .map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
  ];

  const encoder = new TextEncoder();
  let fullResponse = "";

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const chunk of streamOllamaChat(messages, req.signal)) {
          fullResponse += chunk;
          controller.enqueue(encoder.encode(chunk));
        }
      } catch (err) {
        const isAbort = err instanceof Error && err.name === "AbortError";
        if (!isAbort) {
          const errMsg = err instanceof Error ? err.message : "Unknown error talking to Ollama";
          controller.enqueue(encoder.encode(`\n\n[AIRA error: ${errMsg}]`));
        }
      } finally {
        if (fullResponse.trim()) {
          await prisma.conversationMessage.create({
            data: { role: "assistant", content: fullResponse },
          });
        }
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

export async function GET() {
  const history = await prisma.conversationMessage.findMany({
    orderBy: { createdAt: "asc" },
    take: 100,
  });
  return Response.json(history);
}

export async function DELETE() {
  await prisma.conversationMessage.deleteMany({});
  return Response.json({ ok: true });
}
